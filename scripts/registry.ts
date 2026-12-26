const REGISTRY = 'https://registry.npmjs.org';
const TIMEOUT_MS = 30_000;

/** The packages of Prisma 8 that the apps use. All have the same version. */
export const PACKAGES = [
  'orm-framework',
  'orm-toolchain',
  'orm-family-sql',
  'orm-target-postgres',
  'orm-postgres',
];
const MAIN_PACKAGE = '@prisma%2form-postgres';

interface Published {
  readonly 'dist-tags': Record<string, string>;
  readonly versions: Record<string, unknown>;
}

interface Attestations {
  readonly attestations: readonly {
    readonly predicateType: string;
    readonly bundle: { readonly dsseEnvelope: { readonly payload: string } };
  }[];
}

async function request(path: string): Promise<Response> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(`${REGISTRY}/${path}`, { signal }).catch((error) => {
    throw new Error(`Could not reach the npm registry: ${error.message}`);
  });
  if (response.ok || response.status === 404) return response;
  throw new Error(`The npm registry answered ${path} with ${response.status}`);
}

export async function readPublished(): Promise<Published> {
  const response = await request(MAIN_PACKAGE);
  if (!response.ok) throw new Error('The npm registry has no Prisma 8');
  return response.json();
}

/** The exact version of Prisma 8 that a tag such as `dev`, or a version, stands for. */
export function versionOf(
  name: string,
  { 'dist-tags': tags, versions }: Published,
): string | undefined {
  if (Object.hasOwn(tags, name)) return tags[name];
  return Object.hasOwn(versions, name) ? name : undefined;
}

/**
 * The commit of prisma/orm from which a version was published. The packages don't name it, but
 * their provenance, which npm publishes with them, does. For a version without any, npm answers 404.
 */
export async function commitOf(version: string): Promise<string> {
  const response = await request(`-/npm/v1/attestations/${MAIN_PACKAGE}@${version}`);
  return response.ok ? commitIn(await response.json()) : 'unknown';
}

function commitIn({ attestations }: Attestations): string {
  const provenance = attestations.find(({ predicateType }) =>
    predicateType.includes('/provenance/'),
  );
  if (provenance === undefined) return 'unknown';
  const payload = Buffer.from(provenance.bundle.dsseEnvelope.payload, 'base64').toString();
  const [source] = JSON.parse(payload).predicate.buildDefinition.resolvedDependencies;
  return source.digest.gitCommit;
}
