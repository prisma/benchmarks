/** The packages in a pnpm lockfile, as `name` and `name@version`. */
function packagesIn(lockfile: string): Map<string, string[]> {
  const [, section = ''] = /^packages:\n([\s\S]*?)^snapshots:/m.exec(lockfile) ?? [];
  const found = new Map<string, string[]>();
  for (const [, name = '', version = ''] of section.matchAll(/^ {2}'?(@?[^@\s]+)@([^:']+)'?:$/gm)) {
    found.set(name, [...(found.get(name) ?? []), version].sort());
  }
  return found;
}

/** The packages of which the lockfiles have different versions, without our own. */
export function differingPackages(lockfiles: string[]): string[] {
  const all = lockfiles.map(packagesIn);
  const names = new Set(all.flatMap((packages) => [...packages.keys()]));
  return [...names]
    .filter((name) => !name.startsWith('@prisma/orm-'))
    .sort()
    .flatMap((name) => {
      const versions = all.map((packages) => packages.get(name)?.join(' and ') ?? 'none');
      return new Set(versions).size > 1 ? [`${name} ${versions.join(' / ')}`] : [];
    });
}
