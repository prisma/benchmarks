export interface Phase {
  kind: 'open' | 'closed' | 'ladder';
  secs: number;
  settle?: number;
  turns?: number;
  rate?: number;
  conns?: number;
  pace?: number;
  fractions?: number[];
  pause?: number;
}
export interface Experiment {
  clients: string[];
  phases: Phase[];
  rounds?: number;
  warm?: number;
  serverCores?: number[];
  postgresCores?: number[];
  loadCores?: number[];
  rtt?: number;
  disk?: boolean;
  double?: string[];
}

// Does the traffic follow the CPU of the server? A planted server uses 20% more, so it must carry 1/1.2 = 83%.
const layout: Experiment = {
  clients: ['pg', 'pg-copy', 'pg|PLANT=0.2', 'pg|POOL_MAX=10', 'prisma7', 'prisma7|PLANT=0.2', 'prisma8', 'prisma8-copy', 'prisma8|PLANT=0.2', 'prisma8|POOL_MAX=10'],
  warm: 24,
  phases: [
    { kind: 'closed', conns: 32, secs: 4, turns: 3 },
    { kind: 'closed', conns: 64, secs: 4, turns: 1 },
    { kind: 'open', rate: 100, secs: 6, turns: 2 },
    { kind: 'open', rate: 400, secs: 6, turns: 2 },
  ],
};

export const experiments: Record<string, Experiment> = {
  // Longer looks at the slow requests: 300 seconds for each client
  long: {
    clients: ['pg', 'pg-copy', 'prisma7', 'prisma8', 'prisma8-copy', 'prisma8|PLANT=0.1'],
    serverCores: [0],
    postgresCores: [1, 2, 3],
    loadCores: [1, 2, 3],
    rounds: 3,
    warm: 36,
    phases: [
      { kind: 'closed', conns: 32, secs: 4, turns: 4 },
      { kind: 'open', rate: 400, secs: 25, turns: 4 },
    ],
  },
  // Are the stops garbage collection, and does a second core shorten them?
  gcOne: {
    clients: ['pg|GCLOG=1', 'prisma7|GCLOG=1', 'prisma8|GCLOG=1'],
    serverCores: [0],
    postgresCores: [2, 3],
    loadCores: [2, 3],
    phases: [{ kind: 'open', rate: 400, secs: 25, turns: 3 }],
  },
  gcTwo: {
    clients: ['pg|GCLOG=1', 'prisma7|GCLOG=1', 'prisma8|GCLOG=1'],
    serverCores: [0, 1],
    postgresCores: [2, 3],
    loadCores: [2, 3],
    phases: [{ kind: 'open', rate: 400, secs: 25, turns: 3 }],
  },
  // What a nightly run could look like
  main: {
    clients: ['pg', 'pg-copy', 'prisma7', 'prisma8', 'prisma8-copy', 'prisma8|PLANT=0.1'],
    serverCores: [0],
    postgresCores: [1, 2, 3],
    loadCores: [1, 2, 3],
    rounds: 3,
    warm: 36,
    phases: [
      { kind: 'closed', conns: 32, secs: 4, turns: 4 },
      { kind: 'open', rate: 100, secs: 8, turns: 3 },
      { kind: 'open', rate: 400, secs: 10, turns: 3 },
      { kind: 'ladder', fractions: [0.6, 0.7, 0.8, 0.9, 1], secs: 5 },
    ],
  },
  // Node's core pair | the rest
  layoutPair: layout,
  // One core for Node, the other three for all else
  layoutOne: { ...layout, serverCores: [0], postgresCores: [1, 2, 3], loadCores: [1, 2, 3] },
  // One core for Node, two for PostgreSQL, one for the load
  layoutApart: { ...layout, serverCores: [0], postgresCores: [2, 3], loadCores: [1] },
  // The database on the runner's disk
  disk: { ...layout, disk: true, clients: ['pg', 'pg-copy', 'prisma7', 'prisma8', 'prisma8-copy'] },
  // Servers that are quiet between turns, with Node's default and without its memory reducer
  reducer: {
    clients: ['pg', 'pg|REDUCER=1', 'prisma7', 'prisma7|REDUCER=1', 'prisma8', 'prisma8|REDUCER=1'],
    phases: [
      { kind: 'open', rate: 10, secs: 20, turns: 4 },
      { kind: 'open', rate: 100, secs: 10, turns: 3 },
    ],
  },
  // A server that stops for 300 ms every 5 s: what a load generator sees that waits, and one that doesn't
  omission: {
    clients: ['pg', 'pg|STALL=300', 'prisma8', 'prisma8|STALL=300'],
    warm: 15,
    phases: [
      { kind: 'closed', conns: 10, pace: 200, secs: 20, turns: 2 },
      { kind: 'open', rate: 200, secs: 20, turns: 2 },
    ],
  },
  // New servers, never warmed up
  cold: {
    clients: ['pg', 'prisma7', 'prisma8', 'prisma8-copy'],
    warm: 0,
    rounds: 2,
    phases: [{ kind: 'open', rate: 200, secs: 100, settle: 0 }],
  },
};
