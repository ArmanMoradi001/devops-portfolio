'use strict';

/**
 * Unit tests for the result (Express + Socket.IO) service.
 *
 * Run with:
 *     node --test test/*.test.js
 *
 * server.js is a self-bootstrapping script, so each test loads it in an isolated
 * vm context with stubbed `pg`, `socket.io`, `http`, and `async` modules. No
 * Postgres instance or listening TCP port is required.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SERVER_SOURCE = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

function loadServer({ rows = [], queryError = null, connectFailures = 0, port = 0 } = {}) {
  const state = {
    poolConfig: null,
    retryOptions: null,
    connectAttempts: 0,
    queryCalls: [],
    queryCallback: null,
    scores: [],
    logs: [],
    welcomed: [],
    joinedChannels: [],
    subscribeHandlers: {},
    useCalls: [],
    getHandlers: {},
    staticRoot: null,
    listenedPort: null,
    connectionHandler: null,
  };

  const client = {
    query(sql, params, callback) {
      state.queryCalls.push({ sql, params: Array.from(params) });
      state.queryCallback = callback;
    },
  };

  function Pool(config) {
    state.poolConfig = { ...config };
    this.connect = function connect(callback) {
      state.connectAttempts += 1;
      const err = state.connectAttempts <= connectFailures
        ? new Error('db unavailable')
        : null;
      callback(err, err ? undefined : client, () => {});
    };
  }

  function express() {
    return {
      use(...args) { state.useCalls.push(args); },
      get(route, handler) { state.getHandlers[route] = handler; },
    };
  }
  express.urlencoded = () => () => {};
  express.static = (root) => {
    state.staticRoot = root;
    return () => {};
  };

  const asyncFake = {
    retry(opts, task, done) {
      state.retryOptions = { ...opts };
      let remainingFailures = connectFailures;
      function next() {
        task((err, connectedClient) => {
          if (err && remainingFailures > 0) {
            remainingFailures -= 1;
            next();
            return;
          }
          done(err, connectedClient);
        });
      }
      next();
    },
  };

  const httpFake = {
    Server() {
      const server = {
        address: () => ({ port: state.listenedPort }),
        listen(listenPort, callback) {
          state.listenedPort = Number(listenPort);
          if (callback) callback();
          return server;
        },
      };
      return server;
    },
  };

  function socketIo() {
    return {
      on(event, handler) {
        if (event === 'connection') state.connectionHandler = handler;
      },
      sockets: {
        emit(event, payload) {
          state.scores.push({ event, payload });
        },
      },
    };
  }

  const sandbox = {
    __dirname: path.join(__dirname, '..'),
    process: { env: { PORT: String(port) } },
    console: {
      error: (...args) => state.logs.push(args.join(' ')),
      log: (...args) => state.logs.push(args.join(' ')),
    },
    // Stub the 1s polling timer so getVotes does not run forever in tests.
    setTimeout: () => 0,
    require(name) {
      switch (name) {
        case 'express': return express;
        case 'async': return asyncFake;
        case 'pg': return { Pool };
        case 'cookie-parser': return () => () => {};
        case 'http': return httpFake;
        case 'socket.io': return socketIo;
        case 'path': return path;
        default: throw new Error(`Unexpected require('${name}')`);
      }
    },
  };

  vm.runInNewContext(SERVER_SOURCE, sandbox, { filename: 'server.js' });

  state.runQuery = () => {
    assert.ok(state.queryCallback, 'expected getVotes to register a query callback');
    state.queryCallback(queryError, { rows });
  };
  state.connectSocket = () => {
    assert.ok(state.connectionHandler, 'expected a socket.io connection handler');
    const socket = {
      emit(event, payload) { state.welcomed.push({ event, payload: { ...payload } }); },
      on(event, handler) { state.subscribeHandlers[event] = handler; },
      join(channel) { state.joinedChannels.push(channel); },
    };
    state.connectionHandler(socket);
    return socket;
  };

  return state;
}

test('emits aggregated scores from the votes table', () => {
  const state = loadServer({
    rows: [
      { vote: 'a', count: '3' },
      { vote: 'b', count: '2' },
    ],
  });

  assert.equal(state.queryCalls.length, 1);
  assert.match(state.queryCalls[0].sql, /SELECT vote, COUNT\(id\) AS count FROM votes GROUP BY vote/);
  assert.deepEqual(state.queryCalls[0].params, []);

  state.runQuery();

  assert.equal(state.scores.length, 1);
  assert.equal(state.scores[0].event, 'scores');
  assert.equal(state.scores[0].payload, JSON.stringify({ a: 3, b: 2 }));
});

test('emits zeroed scores when no votes exist', () => {
  const state = loadServer({ rows: [] });

  state.runQuery();

  assert.equal(state.scores[0].payload, JSON.stringify({ a: 0, b: 0 }));
});

test('logs query errors without broadcasting scores', () => {
  const state = loadServer({ queryError: new Error('relation "votes" does not exist') });

  state.runQuery();

  assert.deepEqual(state.scores, []);
  assert.ok(state.logs.some((line) => line.includes('Error performing query')));
});

test('retries database connection after transient failures', () => {
  const state = loadServer({ connectFailures: 2, rows: [{ vote: 'a', count: '1' }] });

  assert.deepEqual(state.retryOptions, { times: 1000, interval: 1000 });
  assert.equal(state.connectAttempts, 3);
  assert.equal(state.logs.filter((line) => line === 'Waiting for db').length, 2);
  assert.ok(state.logs.includes('Connected to db'));
  assert.equal(state.queryCalls.length, 1);

  state.runQuery();
  assert.equal(state.scores[0].payload, JSON.stringify({ a: 1, b: 0 }));
});

test('welcomes connected sockets and joins requested channels', () => {
  const state = loadServer();
  const socket = state.connectSocket();

  assert.deepEqual(state.welcomed, [{ event: 'message', payload: { text: 'Welcome!' } }]);

  state.subscribeHandlers.subscribe({ channel: 'scores' });
  assert.deepEqual(state.joinedChannels, ['scores']);
});

test('registers express middleware, static views, and the root route', () => {
  const state = loadServer({ port: 8081 });

  assert.equal(state.useCalls.length, 3); // cookieParser, urlencoded, static
  assert.equal(state.staticRoot, path.join(__dirname, '..', 'views'));
  assert.equal(typeof state.getHandlers['/'], 'function');
  assert.equal(state.listenedPort, 8081);
});

test('characterization: Postgres connection string is currently hardcoded', () => {
  // Stage 3 of roadmap.md replaces this with environment/Secret-based config.
  // Update this assertion when that refactor lands.
  const state = loadServer();

  assert.equal(
    state.poolConfig.connectionString,
    'postgres://postgres:postgres@db/postgres'
  );
});

test('GET / serves views/index.html', () => {
  const state = loadServer();
  const res = {
    sendFile: (file) => {
      assert.equal(file, path.join(__dirname, '..', 'views', 'index.html'));
    },
  };

  state.getHandlers['/']({}, res);
});
