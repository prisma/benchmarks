import glob, sys
v, dist = sys.argv[1:]
f = [f for f in glob.glob(dist + '/*.mjs') if 'var StatementRows = class' in open(f).read()]; assert len(f) == 1; f = f[0]; s = open(f).read()
def ed(a, b):
    global s
    assert s.count(a) == 1, (s.count(a), a); s = s.replace(a, b)
if 'closure' in v: ed('return this.#endAndThrow(error, failedAs, onCloseError);', 'return this.#endAndThrow(error, failedAs, (closeError) => onCloseError?.(closeError, map));')
if 'sync' in v:
    a = s[s.index('\t\tconst steps = await this.#open();\n\t\tconst read = [];'):]; a = a[:a.index('\t\tawait this.#end("succeeded");')]
    ed(a, '''\t\tconst steps = await this.#open();
		const read = [];
		const state = { mapping: false };
		try {
			for (let waiting = readReady(steps, map, read, state); waiting !== void 0; waiting = readReady(steps, map, read, state)) {
				const result = await waiting;
				if (result.done === true) break;
				state.mapping = true;
				read.push(map(result.value));
				state.mapping = false;
			}
		} catch (error) {
			return this.#endAndThrow(error, state.mapping ? "stopped" : "failed", onCloseError);
		}
''')
    ed('var StatementRows = class', '''function readReady(steps, map, read, state) {
	while (true) {
		const step = steps.next();
		if (isRowPromise(step)) return step;
		if (step.done === true) return;
		state.mapping = true;
		read.push(map(step.value));
		state.mapping = false;
	}
}
var StatementRows = class''')
if 'same' in v: ed('return this.#rows.readAll((row) => map(first(row)), onCloseError);', 'return this.#rows.readAll(map === sameRow ? first : (row) => map(first(row)), onCloseError);')
if 'own' in v:
    ed('const isPromise = isThenable(given);', 'const isPromise = isGivenPromise(given);'); ed('return isThenable(given) ? Promise', 'return isGivenPromise(given) ? Promise')
    ed('var FirstReadRows = class', '''function isGivenPromise(given) {
	return typeof given === "object" && given !== null && "then" in given && typeof given.then === "function";
}
var FirstReadRows = class''')
open(f, 'w').write(s)
