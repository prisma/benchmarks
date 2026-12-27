/** The packages in a pnpm lockfile, as `name@version`. */
export function packagesIn(lockfile: string): string[] {
  const [, section = ''] = /^packages:\n([\s\S]*?)^snapshots:/m.exec(lockfile) ?? [];
  return [...section.matchAll(/^ {2}'?(@?[^@\s]+@[^:']+)'?:$/gm)].map(([, found = '']) => found);
}

function versionsByName(packages: readonly string[]): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const each of packages) {
    const at = each.indexOf('@', 1);
    const name = each.slice(0, at);
    found.set(name, [...(found.get(name) ?? []), each.slice(at + 1)].sort());
  }
  return found;
}

/** The packages of which the builds have different versions, without our own. */
export function differingPackages(builds: readonly (readonly string[])[]): string[] {
  const all = builds.map(versionsByName);
  const names = new Set(all.flatMap((packages) => [...packages.keys()]));
  return [...names]
    .filter((name) => !name.startsWith('@prisma/orm-'))
    .sort()
    .flatMap((name) => {
      const versions = all.map((packages) => packages.get(name)?.join(' and ') ?? 'none');
      return new Set(versions).size > 1 ? [`${name} ${versions.join(' / ')}`] : [];
    });
}
