/** Cuts the code that was measured out of a file, so that an answer can show it. */
import ts from 'typescript';
import type { Task, Way } from '../results.ts';

/** The call that does each task (see `Calls` in shop/server.ts). */
const CALLS: Partial<Record<Task, string>> = {
  'product page': 'product',
  category: 'productsInCategory',
  'add to cart': 'addToCart',
  'my orders': 'myOrders',
  checkout: 'checkout',
  'customers with their latest orders': 'customerList',
  'customers with what they spent': 'customersWithSpending',
  'next order to pack': 'takeOrderToPack',
  'all orders': 'allOrders',
  'order by tracking number': 'orderWithTrackingNumber',
};

export interface Cut {
  /** Of the call itself. */
  readonly lines: readonly [first: number, last: number];
  /** The constants that it uses, such as its SQL, and then the call. */
  readonly text: string;
}

const nameOf = (node: ts.ObjectLiteralElementLike): string | undefined =>
  node.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))
    ? node.name.text
    : undefined;

/** All calls with this name, each with the name of the way that it stands under, if any. */
function callsNamed(file: ts.SourceFile, call: string) {
  const found: { readonly node: ts.ObjectLiteralElementLike; readonly way?: string }[] = [];
  const visit = (node: ts.Node, way?: string): void => {
    if (ts.isObjectLiteralExpression(node)) {
      for (const each of node.properties) {
        const name = nameOf(each);
        if (name === call) found.push({ node: each, ...(way !== undefined && { way }) });
        const isGroup = ts.isPropertyAssignment(each) && ts.isStringLiteral(each.name);
        ts.forEachChild(each, (child) => visit(child, isGroup ? name : way));
      }
      return;
    }
    ts.forEachChild(node, (child) => visit(child, way));
  };
  visit(file);
  return found;
}

/** What opens the database stands for the connection, and says nothing about the task. */
const OPENS = /^(await )?(open\w+\(|db\.runtime\()/;

/** The constants in reach that a piece of code uses, also through each other, in the order of the file. */
function constantsIn(file: ts.SourceFile, node: ts.Node): ts.VariableStatement[] {
  const declared = new Map<string, ts.VariableStatement>();
  const collect = (each: ts.Node): void => {
    if (each === node) return;
    const isInReach = each.parent?.pos <= node.pos && node.end <= each.parent?.end;
    if (ts.isVariableStatement(each) && isInReach) {
      for (const { name, initializer } of each.declarationList.declarations) {
        if (!ts.isIdentifier(name) || !initializer || OPENS.test(initializer.getText(file)))
          continue;
        const holdsTheCall = initializer.pos <= node.pos && node.end <= initializer.end;
        if (holdsTheCall) continue;
        declared.set(name.text, each);
      }
    }
    ts.forEachChild(each, collect);
  };
  collect(file);
  const used = new Set<ts.VariableStatement>();
  const look = (each: ts.Node): void => {
    const isOnlyName =
      ts.isIdentifier(each) &&
      ((ts.isPropertyAccessExpression(each.parent) && each.parent.name === each) ||
        (ts.isPropertyAssignment(each.parent) && each.parent.name === each));
    const constant = ts.isIdentifier(each) && !isOnlyName ? declared.get(each.text) : undefined;
    if (constant && !used.has(constant)) {
      used.add(constant);
      look(constant);
    }
    ts.forEachChild(each, look);
  };
  look(node);
  return [...used].sort((a, b) => a.pos - b.pos);
}

/** Without the indentation that the code has in its file. */
function textOf(file: ts.SourceFile, node: ts.Node): string {
  const start = node.getStart(file);
  const { character } = file.getLineAndCharacterOfPosition(start);
  return file.text
    .slice(start, node.end)
    .replaceAll(new RegExp(`\\n {1,${Math.max(character, 1)}}`, 'g'), (spaces) =>
      character === 0 ? spaces : '\n',
    );
}

/** The files that change how all calls are sent, and have none of their own. */
const WHOLE_FILES = /\/(named-statements|relation-joins-app)\.ts$/;

/** Nothing if the file doesn't do the task in this way. */
export function cutCode(source: string, task: Task, { code, option }: Way): Cut | undefined {
  if (WHOLE_FILES.test(code)) {
    const text = source.trimEnd();
    return { lines: [1, text.split('\n').length], text };
  }
  const call = CALLS[task];
  if (call === undefined) return undefined;
  const file = ts.createSourceFile(code, source, ts.ScriptTarget.Latest, true);
  const all = callsNamed(file, call);
  const slug = option?.replaceAll(' ', '-');
  const found = all.find(({ way }) => way === slug) ?? all.find(({ way }) => way === undefined);
  if (found === undefined) return undefined;
  const lineOf = (position: number) => file.getLineAndCharacterOfPosition(position).line + 1;
  return {
    lines: [lineOf(found.node.getStart(file)), lineOf(found.node.end)],
    text: [...constantsIn(file, found.node), found.node]
      .map((each) => textOf(file, each))
      .join('\n\n'),
  };
}
