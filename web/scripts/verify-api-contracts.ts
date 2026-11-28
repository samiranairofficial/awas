import { rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgoraClient, Agent } from 'agora-agents';
import { RtcTokenBuilder } from 'agora-token';
import { NextRequest } from 'next/server';

// The checks run against a throwaway database file, never the real one.
const TEST_DB = path.join(os.tmpdir(), `awas-verify-${process.pid}.db`);
process.env.AWAS_DB_URL = `file:${TEST_DB}`;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function getJson(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

process.env.NEXT_PUBLIC_AGORA_APP_ID = '0123456789abcdef0123456789abcdef';
process.env.NEXT_AGORA_APP_CERTIFICATE = 'fedcba9876543210fedcba9876543210';

async function verifyGenerateAgoraTokenRoute() {
  const { GET: generateAgoraToken } =
    await import('../app/api/generate-agora-token/route');
  const originalBuildTokenWithRtm = RtcTokenBuilder.buildTokenWithRtm;
  let tokenBuilderArgs: unknown[] | null = null;

  RtcTokenBuilder.buildTokenWithRtm = ((...args: unknown[]) => {
    tokenBuilderArgs = args;
    return 'mock-rtc-rtm-token';
  }) as typeof RtcTokenBuilder.buildTokenWithRtm;

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/generate-agora-token?uid=4321&channel=test-channel',
    );
    const response = await generateAgoraToken(request);
    const body = await getJson(response);

    assert(
      response.status === 200,
      'GET /api/generate-agora-token should return 200',
    );
    assert(
      body.token === 'mock-rtc-rtm-token',
      'GET /api/generate-agora-token should return the built token',
    );
    assert(
      body.uid === '4321',
      'GET /api/generate-agora-token should preserve the requested uid',
    );
    assert(
      body.channel === 'test-channel',
      'GET /api/generate-agora-token should preserve the requested channel',
    );

    assert(
      Array.isArray(tokenBuilderArgs),
      'GET /api/generate-agora-token should call buildTokenWithRtm',
    );
    assert(
      tokenBuilderArgs?.[2] === 'test-channel',
      'buildTokenWithRtm should use the requested channel',
    );
    assert(
      tokenBuilderArgs?.[3] === '4321',
      'buildTokenWithRtm should receive the requested uid as account string',
    );
  } finally {
    RtcTokenBuilder.buildTokenWithRtm = originalBuildTokenWithRtm;
  }
}

async function verifyGenerateAgoraTokenReplacesZeroUid() {
  const { GET: generateAgoraToken } =
    await import('../app/api/generate-agora-token/route');
  const originalBuildTokenWithRtm = RtcTokenBuilder.buildTokenWithRtm;
  let tokenBuilderArgs: unknown[] | null = null;

  RtcTokenBuilder.buildTokenWithRtm = ((...args: unknown[]) => {
    tokenBuilderArgs = args;
    return 'mock-rtc-rtm-token';
  }) as typeof RtcTokenBuilder.buildTokenWithRtm;

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/generate-agora-token?uid=0&channel=test-channel',
    );
    const response = await generateAgoraToken(request);
    const body = await getJson(response);

    assert(
      response.status === 200,
      'GET /api/generate-agora-token?uid=0 should return 200',
    );
    assert(
      typeof body.uid === 'string' && body.uid !== '0',
      'GET /api/generate-agora-token?uid=0 should generate an RTM-safe uid',
    );
    assert(
      Array.isArray(tokenBuilderArgs) && tokenBuilderArgs[3] === body.uid,
      'buildTokenWithRtm should mint the token for the generated uid',
    );
  } finally {
    RtcTokenBuilder.buildTokenWithRtm = originalBuildTokenWithRtm;
  }
}

async function verifyChatCompletionsMissingEnv() {
  const { createChatCompletionsHandler } =
    await import('../lib/chat-completions');
  const originalApiKey = process.env.NEXT_LLM_API_KEY;
  const originalUrl = process.env.NEXT_LLM_URL;

  delete process.env.NEXT_LLM_API_KEY;
  delete process.env.NEXT_LLM_URL;

  const handler = createChatCompletionsHandler({
    createOpenAIClient: (() => {
      throw new Error('createOpenAI should not be called when env is missing');
    }) as never,
    streamTextImpl: (() => {
      throw new Error('streamText should not be called when env is missing');
    }) as never,
  });

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/chat/completions',
      {
        body: JSON.stringify({ messages: [] }),
        method: 'POST',
      },
    );
    const response = await handler(request);
    const body = await getJson(response);

    assert(
      response.status === 500,
      'POST /api/chat/completions should reject missing LLM env',
    );
    assert(
      body.error === 'NEXT_LLM_API_KEY and NEXT_LLM_URL must be set',
      'POST /api/chat/completions should explain missing LLM env',
    );
  } finally {
    if (originalApiKey === undefined) {
      delete process.env.NEXT_LLM_API_KEY;
    } else {
      process.env.NEXT_LLM_API_KEY = originalApiKey;
    }
    if (originalUrl === undefined) {
      delete process.env.NEXT_LLM_URL;
    } else {
      process.env.NEXT_LLM_URL = originalUrl;
    }
  }
}

async function verifyChatCompletionsInvalidJson() {
  const { createChatCompletionsHandler } =
    await import('../lib/chat-completions');
  const originalApiKey = process.env.NEXT_LLM_API_KEY;
  const originalUrl = process.env.NEXT_LLM_URL;
  process.env.NEXT_LLM_API_KEY = 'test-key';
  process.env.NEXT_LLM_URL = 'https://example.test/v1/chat/completions';

  const handler = createChatCompletionsHandler({
    createOpenAIClient: (() => {
      throw new Error('createOpenAI should not be called for invalid JSON');
    }) as never,
    streamTextImpl: (() => {
      throw new Error('streamText should not be called for invalid JSON');
    }) as never,
  });

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/chat/completions',
      {
        body: '{not json',
        method: 'POST',
      },
    );
    const response = await handler(request);
    const body = await getJson(response);

    assert(
      response.status === 400,
      'POST /api/chat/completions should reject invalid JSON',
    );
    assert(
      body.error === 'Invalid JSON body',
      'POST /api/chat/completions should explain invalid JSON',
    );
  } finally {
    if (originalApiKey === undefined) {
      delete process.env.NEXT_LLM_API_KEY;
    } else {
      process.env.NEXT_LLM_API_KEY = originalApiKey;
    }
    if (originalUrl === undefined) {
      delete process.env.NEXT_LLM_URL;
    } else {
      process.env.NEXT_LLM_URL = originalUrl;
    }
  }
}

async function verifyChatCompletionsSseDone() {
  const { createChatCompletionsHandler } =
    await import('../lib/chat-completions');
  const originalApiKey = process.env.NEXT_LLM_API_KEY;
  const originalUrl = process.env.NEXT_LLM_URL;
  process.env.NEXT_LLM_API_KEY = 'test-key';
  process.env.NEXT_LLM_URL = 'https://example.test/v1/chat/completions';

  let capturedBaseUrl: string | undefined;
  let capturedModelId: string | undefined;
  let capturedMessages: unknown;

  const handler = createChatCompletionsHandler({
    createOpenAIClient: ((options: { baseURL?: string }) => {
      capturedBaseUrl = options.baseURL;
      return (modelId: string) => {
        capturedModelId = modelId;
        return { modelId };
      };
    }) as never,
    streamTextImpl: ((options: { messages?: unknown }) => {
      capturedMessages = options.messages;
      return {
        textStream: (async function* () {
          yield 'hello';
          yield ' world';
        })(),
      };
    }) as never,
  });

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/chat/completions',
      {
        body: JSON.stringify({
          model: 'caller-model-ignored-for-routing',
          messages: [{ role: 'user', content: 'Hi' }],
        }),
        method: 'POST',
      },
    );
    const response = await handler(request);
    const text = await response.text();

    assert(
      response.status === 200,
      'POST /api/chat/completions should return 200 for a valid request',
    );
    assert(
      response.headers.get('content-type') === 'text/event-stream',
      'POST /api/chat/completions should return SSE content type',
    );
    assert(
      capturedBaseUrl === 'https://example.test/v1',
      'POST /api/chat/completions should pass base URL without /chat/completions',
    );
    assert(
      capturedModelId === 'gpt-4o',
      'POST /api/chat/completions should route to the pinned server model',
    );
    assert(
      JSON.stringify(capturedMessages) ===
        JSON.stringify([{ role: 'user', content: 'Hi' }]),
      'POST /api/chat/completions should pass request messages to streamText',
    );
    assert(
      text.includes('data: [DONE]'),
      'POST /api/chat/completions should terminate with [DONE]',
    );
    assert(
      text.includes('"content":"hello"') && text.includes('"content":" world"'),
      'POST /api/chat/completions should stream text chunks as OpenAI-compatible deltas',
    );
  } finally {
    if (originalApiKey === undefined) {
      delete process.env.NEXT_LLM_API_KEY;
    } else {
      process.env.NEXT_LLM_API_KEY = originalApiKey;
    }
    if (originalUrl === undefined) {
      delete process.env.NEXT_LLM_URL;
    } else {
      process.env.NEXT_LLM_URL = originalUrl;
    }
  }
}

async function verifyInviteAgentValidation() {
  const { POST: inviteAgent } = await import('../app/api/invite-agent/route');
  const request = new NextRequest('http://localhost:3000/api/invite-agent', {
    body: JSON.stringify({ channel_name: 'missing-requester' }),
    method: 'POST',
  });
  const response = await inviteAgent(request);
  const body = await getJson(response);

  assert(
    response.status === 400,
    'POST /api/invite-agent should reject missing fields',
  );
  assert(
    body.error === 'channel_name and requester_id are required',
    'POST /api/invite-agent should explain validation failure',
  );
}

async function verifyInviteAgentSuccess() {
  const { POST: inviteAgent } = await import('../app/api/invite-agent/route');
  const originalCreateSession = Agent.prototype.createSession;
  let capturedSessionConfig: {
    channel?: string;
    agentUid?: string;
    remoteUids?: string[];
  } | null = null;

  Agent.prototype.createSession = ((sessionConfig: unknown) => {
    capturedSessionConfig = sessionConfig as {
      channel?: string;
      agentUid?: string;
      remoteUids?: string[];
    };
    return {
      start: async () => 'mock-agent-id',
    };
  }) as unknown as typeof Agent.prototype.createSession;

  try {
    const request = new NextRequest('http://localhost:3000/api/invite-agent', {
      body: JSON.stringify({
        requester_id: 'user-4321',
        channel_name: 'test-channel',
      }),
      method: 'POST',
    });
    const response = await inviteAgent(request);
    const body = await getJson(response);

    assert(
      response.status === 200,
      'POST /api/invite-agent should return 200 on success',
    );
    assert(
      body.agent_id === 'mock-agent-id',
      'POST /api/invite-agent should return the started agent id',
    );
    assert(
      body.state === 'RUNNING',
      'POST /api/invite-agent should return RUNNING state',
    );
    assert(
      capturedSessionConfig !== null,
      'POST /api/invite-agent should call createSession',
    );
    const sessionConfig = capturedSessionConfig as {
      channel?: string;
      agentUid?: string;
      remoteUids?: string[];
    };

    assert(
      sessionConfig.channel === 'test-channel',
      'POST /api/invite-agent should pass the requested channel to createSession',
    );
    assert(
      sessionConfig.agentUid === '123456',
      'POST /api/invite-agent should use the shared default agent UID',
    );
    assert(
      JSON.stringify(sessionConfig.remoteUids) ===
        JSON.stringify(['user-4321']),
      'POST /api/invite-agent should scope the session to the requesting user',
    );
  } finally {
    Agent.prototype.createSession = originalCreateSession;
  }
}

async function verifyStopConversationValidation() {
  const { POST: stopConversation } =
    await import('../app/api/stop-conversation/route');
  const request = new NextRequest(
    'http://localhost:3000/api/stop-conversation',
    {
      body: JSON.stringify({}),
      method: 'POST',
    },
  );
  const response = await stopConversation(request);
  const body = await getJson(response);

  assert(
    response.status === 400,
    'POST /api/stop-conversation should reject missing agent_id',
  );
  assert(
    body.error === 'agent_id is required',
    'POST /api/stop-conversation should explain validation failure',
  );
}

async function verifyStopConversationSuccess() {
  const { POST: stopConversation } =
    await import('../app/api/stop-conversation/route');
  const originalStopAgent = AgoraClient.prototype.stopAgent;
  let stoppedAgentId: string | null = null;

  AgoraClient.prototype.stopAgent = async function (
    this: AgoraClient,
    agentId: string,
  ) {
    stoppedAgentId = agentId;
  } as typeof AgoraClient.prototype.stopAgent;

  try {
    const request = new NextRequest(
      'http://localhost:3000/api/stop-conversation',
      {
        body: JSON.stringify({ agent_id: 'mock-agent-id' }),
        method: 'POST',
      },
    );
    const response = await stopConversation(request);
    const body = await getJson(response);

    assert(
      response.status === 200,
      'POST /api/stop-conversation should return 200 on success',
    );
    assert(
      body.success === true,
      'POST /api/stop-conversation should return success',
    );
    assert(
      stoppedAgentId === 'mock-agent-id',
      'POST /api/stop-conversation should call stopAgent with the requested agent id',
    );
  } finally {
    AgoraClient.prototype.stopAgent = originalStopAgent;
  }
}

// ---------------------------------------------------------------- AWAS device and kiosk routes

type Json = Record<string, unknown>;

async function postLevel(body: unknown, query = '') {
  const { POST } = await import('../app/api/level/route');
  const response = await POST(
    new NextRequest(`http://localhost:3000/api/level${query}`, {
      body: typeof body === 'string' ? body : JSON.stringify(body),
      method: 'POST',
    }),
  );
  return { response, body: (await response.json()) as Json };
}

async function getKiosk(device: string) {
  const { GET } = await import('../app/api/kiosk/route');
  const response = await GET(new NextRequest(`http://localhost:3000/api/kiosk?device=${device}`));
  return { response, body: (await response.json()) as Json };
}

async function postKiosk(device: string, body: Json) {
  const { POST } = await import('../app/api/kiosk/route');
  const response = await POST(
    new NextRequest(`http://localhost:3000/api/kiosk?device=${device}`, {
      body: JSON.stringify(body),
      method: 'POST',
    }),
  );
  return { response, body: (await response.json()) as Json };
}

/** The exact message the Mosaico firmware sends, and the keys it reads back. */
async function verifyLevelDeviceContract() {
  const { response, body } = await postLevel({
    distance_mm: 152,
    light: 40,
    pir: false,
    touch: -1,
    button: false,
  });
  assert(response.status === 200, 'POST /api/level should accept the firmware body');
  for (const key of ['level', 'hazard', 'siren', 'powerOut', 'lang', 'waterCm', 'etaMin', 'screen']) {
    assert(key in body, `POST /api/level reply should keep the "${key}" key`);
  }
  const screen = body.screen as Json;
  for (const key of ['color', 'title', 'line', 'sub', 'night']) {
    assert(key in screen, `POST /api/level reply should keep screen.${key}`);
  }
  assert(body.level === 'SAFE', 'a 152 mm reading (4.8 cm of water) should be SAFE');
  assert(body.waterCm === 4.8, 'distance should convert to water height with emptyMm 200');
  assert(body.hazard === 'flood', 'a new device should be on flood watch');
}

async function verifyLevelNeedsThreeReadings() {
  // 120 mm is 8 cm of water: above the 6 cm WATCH line.
  const first = await postLevel({ distance_mm: 120 });
  const second = await postLevel({ distance_mm: 120 });
  assert(
    first.body.level === 'SAFE' && second.body.level === 'SAFE',
    'the level should not change until three readings in a row agree',
  );
  const third = await postLevel({ distance_mm: 120 });
  assert(third.body.level === 'WATCH', 'the third agreeing reading should change the level');

  // One splash to 18 cm must not trigger EVACUATE.
  const splash = await postLevel({ distance_mm: 20 });
  assert(splash.body.level === 'WATCH', 'a single splash reading should not change the level');
}

async function verifyLevelRejectsBadInput() {
  const notJson = await postLevel('this is not json');
  assert(notJson.response.status === 400, 'POST /api/level should reject a body that is not JSON');

  const notObject = await postLevel([1, 2, 3]);
  assert(notObject.response.status === 400, 'POST /api/level should reject a body that is not an object');

  const unknown = await postLevel({ device_id: 'no-such-kiosk', water_cm: 3 });
  assert(unknown.response.status === 404, 'POST /api/level should return 404 for an unknown device');

  // A sensor sending rubbish must not cost the kiosk its reply.
  const rubbish = await postLevel({ distance_mm: 'abc', light: null, pir: 'yes' });
  assert(rubbish.response.status === 200, 'POST /api/level should drop bad fields, not fail');
  assert(rubbish.body.level === 'WATCH', 'bad fields should leave the level alone');
}

async function verifyDevicesAreSeparate() {
  for (let i = 0; i < 3; i++) await postLevel({ device_id: 'kiosk-3', water_cm: 20 });
  const three = await getKiosk('kiosk-3');
  const one = await getKiosk('kiosk-1');
  assert(three.body.level === 'EVACUATE', 'kiosk-3 should reach EVACUATE from its own readings');
  assert(one.body.level === 'WATCH', "kiosk-1 should keep its own level when kiosk-3's changes");
  assert(
    (three.body.site as Json).id === 'menara-kenanga',
    'a snapshot should say which site the device is at',
  );

  const byQuery = await postLevel({ water_cm: 1 }, '?device=kiosk-4');
  assert(byQuery.response.status === 200, 'POST /api/level should accept ?device= as well');

  const { GET } = await import('../app/api/devices/route');
  const list = (await (await GET()).json()) as { devices: Json[]; areas: Json[] };
  assert(list.devices.length === 6, 'GET /api/devices should list the six sample devices');
  const levels = Object.fromEntries(list.devices.map((d) => [d.id, d.level]));
  assert(
    levels['kiosk-1'] === 'WATCH' && levels['kiosk-3'] === 'EVACUATE' && levels['kiosk-2'] === 'SAFE',
    'GET /api/devices should report each device at its own level',
  );
  const area = list.areas.find((a) => a.id === 'kenanga-bandar');
  assert(area?.level === 'EVACUATE', "an area should take the level of its worst kiosk");
}

async function verifyReadingsAreStored() {
  const { GET } = await import('../app/api/devices/[id]/route');
  const response = await GET(new NextRequest('http://localhost:3000/api/devices/kiosk-1'), {
    params: Promise.resolve({ id: 'kiosk-1' }),
  });
  const body = (await response.json()) as { device: Json; readings: Json[] };
  assert(response.status === 200, 'GET /api/devices/[id] should return 200');
  assert(body.readings.length === 5, 'every water reading from the device should be stored');
  assert(body.readings[0].waterCm === 18, 'stored readings should come newest first');
  assert(body.readings[0].distanceMm === 20, 'the raw sensor distance should be stored too');

  const missing = await GET(new NextRequest('http://localhost:3000/api/devices/nope'), {
    params: Promise.resolve({ id: 'nope' }),
  });
  assert(missing.status === 404, 'GET /api/devices/[id] should return 404 for an unknown device');
}

async function verifyKioskControlsAndFire() {
  const fire = await postKiosk('kiosk-4', { action: 'hazard', hazard: 'fire' });
  assert(fire.body.hazard === 'fire' && fire.body.siren === true, 'a fire report should sound the siren');

  const { GET } = await import('../app/api/level/route');
  const reply = (await (
    await GET(new NextRequest('http://localhost:3000/api/level?device=kiosk-4'))
  ).json()) as { screen: Json };
  assert(reply.screen.title === 'GET OUT NOW', 'the device screen should show the fire headline');
  assert(
    reply.screen.sub === 'The bus bay outside Exit A',
    "the device screen should show that site's own assembly point",
  );
  await postKiosk('kiosk-4', { action: 'hazard', hazard: 'flood' });

  const unknownAction = await postKiosk('kiosk-1', { action: 'dance' });
  assert(
    unknownAction.response.status === 400 && unknownAction.body.error === 'unknown action',
    'POST /api/kiosk should reject an unknown action',
  );
  const badLevel = await postKiosk('kiosk-1', { action: 'level', level: 'PANIC' });
  assert(badLevel.response.status === 400, 'POST /api/kiosk should reject an unknown level');
  const missing = await getKiosk('no-such-kiosk');
  assert(missing.response.status === 404, 'GET /api/kiosk should return 404 for an unknown device');
}

/** A flood at one kiosk cuts the route another kiosk was sending people along. */
async function verifyReroutingAcrossDevices() {
  // kiosk-1 is the real Mosaico, in Hulu Langat, the only kiosk in its district.
  const live = await postKiosk('kiosk-1', { action: 'level', level: 'EVACUATE' });
  assert(
    (live.body.site as Json).id === 'dewan-seroja-hulu' &&
      (live.body.centre as Json).id === 'dewan-pekan-seroja',
    "at EVACUATE the centre in the live kiosk's own area is cut off, so the next one is used",
  );

  const evac = await postKiosk('kiosk-5', { action: 'level', level: 'EVACUATE' });
  assert(
    (evac.body.centre as Json).id === 'dewan-mutiara',
    "at EVACUATE the centre in the kiosk's own area is cut off, so the next one is used",
  );

  await postKiosk('kiosk-2', { action: 'level', level: 'EVACUATE' });
  const rerouted = await getKiosk('kiosk-5');
  assert(
    (rerouted.body.centre as Json).id === 'smk-bukit-permai',
    'a flood at the Taman Mutiara kiosk should reroute the Seri Aman kiosk',
  );
  assert(
    ((await getKiosk('kiosk-1')).body.centre as Json).id === 'dewan-pekan-seroja',
    'a flood in another district should not change the live kiosk\'s route',
  );

  await postKiosk('kiosk-2', { action: 'level', level: 'SAFE' });
  await postKiosk('kiosk-5', { action: 'area', area: 'mutiara', level: 'EVACUATE' });
  const byHand = await getKiosk('kiosk-5');
  assert(
    (byHand.body.centre as Json).id === 'smk-bukit-permai',
    'an area level set by hand should cut routes the same way',
  );
  await postKiosk('kiosk-5', { action: 'area', area: 'mutiara', level: 'SAFE' });
  await postKiosk('kiosk-5', { action: 'level', level: 'SAFE' });
}

/** Areas and sites, as the citizen app reads them. */
async function verifyAreasAndSites() {
  const { GET: getAreas } = await import('../app/api/areas/route');
  const areas = ((await (await getAreas()).json()) as { areas: Json[] }).areas;
  assert(areas.length === 12, 'GET /api/areas should list the twelve sample areas');
  const bandar = areas.find((a) => a.id === 'kenanga-bandar');
  assert(bandar?.level === 'EVACUATE', 'GET /api/areas should give each area its current level');
  assert(
    JSON.stringify(bandar?.sites) === JSON.stringify(['menara-kenanga']),
    'GET /api/areas should list the sites in each area',
  );

  const { GET: getSites } = await import('../app/api/sites/route');
  const sites = ((await (await getSites()).json()) as { sites: Json[] }).sites;
  assert(sites.length === 6, 'GET /api/sites should list the six sample sites');
  assert(
    JSON.stringify(areas.find((a) => a.id === 'mutiara')?.sites) ===
      JSON.stringify(['pangsapuri-mutiara', 'surau-mutiara']),
    'GET /api/areas should list both sites in an area that has two',
  );
  const tower = sites.find((s) => s.id === 'menara-kenanga');
  assert(
    tower?.level === 'EVACUATE' && tower?.type === 'office' && tower?.access === 'private',
    'GET /api/sites should give level, type and access for each site',
  );

  const { GET: getSite } = await import('../app/api/sites/[id]/route');
  const response = await getSite(new NextRequest('http://localhost:3000/api/sites/stesen-kenanga'), {
    params: Promise.resolve({ id: 'stesen-kenanga' }),
  });
  const detail = (await response.json()) as {
    site: Json;
    plan: { fire: { assembly: string; steps: { en: string[]; ms: string[] } }; flood: Json };
    centres: Json[];
    nearestCentreId: string | null;
  };
  assert(response.status === 200, 'GET /api/sites/[id] should return 200');
  assert(
    detail.plan.fire.assembly === 'The bus bay outside Exit A',
    "GET /api/sites/[id] should return that site's own assembly point",
  );
  assert(
    detail.plan.fire.steps.en.length > 0 && detail.plan.fire.steps.ms.length > 0,
    'GET /api/sites/[id] should return fire steps in English and BM',
  );
  // The office tower's kiosk is at EVACUATE, which floods Pusat Bandar Kenanga:
  // the station's first centre is routed through it, so it must be unreachable.
  assert(detail.centres[0].reachable === false, 'a centre behind a flooded area should be unreachable');
  assert(
    detail.nearestCentreId === 'smk-bukit-kenanga',
    'GET /api/sites/[id] should name the nearest centre that can still be reached',
  );

  const missing = await getSite(new NextRequest('http://localhost:3000/api/sites/nope'), {
    params: Promise.resolve({ id: 'nope' }),
  });
  assert(missing.status === 404, 'GET /api/sites/[id] should return 404 for an unknown site');
}

/** Flags: caution by itself at WATCH, an alert for an operator at EVACUATE, a warning once verified. */
async function verifyFlags() {
  const { GET: getFlags } = await import('../app/api/flags/route');
  const { POST: actOn } = await import('../app/api/flags/[id]/route');
  const { GET: getAreas } = await import('../app/api/areas/route');
  const { setSession } = await import('../lib/kiosk-agent');

  const open = async () => ((await (await getFlags()).json()) as { flags: Json[] }).flags;
  const forStation = async () => (await open()).filter((f) => f.siteId === 'stesen-kenanga');
  const act = async (id: string, action: unknown, note?: unknown) => {
    const response = await actOn(
      new NextRequest(`http://localhost:3000/api/flags/${id}`, {
        body: JSON.stringify(note === undefined ? { action } : { action, note }),
        method: 'POST',
      }),
      { params: Promise.resolve({ id }) },
    );
    return { response, body: (await response.json()) as Json };
  };

  // The earlier fire report at the station left an alert waiting. Dismiss it to start clean.
  const leftover = await forStation();
  assert(
    leftover.length === 1 && leftover[0].state === 'UNVERIFIED' && leftover[0].hazard === 'fire',
    'a fire report should raise an alert that waits for an operator',
  );
  const dismissed = await act(leftover[0].id as string, 'dismiss');
  assert(dismissed.body.flag && (dismissed.body.flag as Json).state === 'DISMISSED', 'dismiss should close an alert');
  assert((await forStation()).length === 0, 'a dismissed flag should leave the open list');

  // WATCH flags a caution with nobody doing anything.
  await postKiosk('kiosk-4', { action: 'level', level: 'WATCH' });
  let flags = await forStation();
  assert(flags.length === 1 && flags[0].state === 'CAUTION', 'WATCH should flag a caution by itself');
  const id = flags[0].id as string;

  // Back to safe closes a caution by itself, and a new WATCH opens a new one.
  await postKiosk('kiosk-4', { action: 'level', level: 'SAFE' });
  assert((await forStation()).length === 0, 'a caution should close by itself when the water is safe again');
  await postKiosk('kiosk-4', { action: 'level', level: 'WATCH' });
  flags = await forStation();
  assert(flags.length === 1 && flags[0].id !== id, 'a new WATCH should open a new caution');
  const second = flags[0].id as string;

  // EVACUATE turns the same flag into an alert, not a second flag.
  await postKiosk('kiosk-4', { action: 'level', level: 'EVACUATE' });
  flags = await forStation();
  assert(
    flags.length === 1 && flags[0].id === second && flags[0].state === 'UNVERIFIED',
    'a caution that gets worse should become the alert, with one flag per site',
  );
  assert((await open())[0].state === 'UNVERIFIED', 'alerts waiting for an operator should come first');
  assert((await act(second, 'dispatch')).response.status === 409, 'an alert must be verified before dispatch');

  const areasBefore = ((await (await getAreas()).json()) as { areas: Json[] }).areas;
  assert(
    areasBefore.find((a) => a.id === 'kenanga-stesen')?.warning === null,
    'an area should not be under warning before an operator verifies',
  );

  // Verify warns the area: the area carries the warning and its kiosks speak.
  const said: string[] = [];
  setSession('kiosk-4', {
    update: async () => {},
    say: async (text: string) => {
      said.push(text);
    },
  } as never);
  const verified = await act(second, 'verify');
  assert((verified.body.flag as Json).state === 'WARNING', 'verify should turn an alert into a warning');
  assert(said.length === 2, 'every kiosk in the warned area should speak the warning in two languages');
  setSession('kiosk-4', null);
  const areasAfter = ((await (await getAreas()).json()) as { areas: Json[] }).areas;
  assert(
    JSON.stringify(areasAfter.find((a) => a.id === 'kenanga-stesen')?.warning) ===
      JSON.stringify({ hazard: 'flood' }),
    'a verified warning should show on the area for the citizen app',
  );

  // Rules for the operator's buttons.
  assert((await act(second, 'dismiss')).response.status === 409, 'a warning cannot be dismissed');
  assert((await act(second, 'dance')).response.status === 400, 'an unknown action should be rejected');
  assert((await act('f_nope', 'verify')).response.status === 404, 'an unknown flag should return 404');

  // Hand to dispatch: recorded once, with the note, and the warning stays live.
  const sheet = (await forStation())[0];
  const handover = sheet.handover as Json;
  assert(typeof sheet.verifiedAt === 'number' && sheet.dispatchedAt === null, 'a verified flag should carry when it was verified');
  assert(
    typeof handover.assembly === 'string' && handover.assembly !== '' && typeof (handover.contact as Json).phone === 'string',
    'a flag should carry the handover details from the site record',
  );
  assert((await act(second, 'dispatch', 'x'.repeat(1001))).response.status === 400, 'a note that is too long should be rejected');
  const dispatched = await act(second, 'dispatch', '  Two people on the platform.  ');
  const passed = dispatched.body.flag as Json;
  assert(
    dispatched.response.status === 200 && passed.state === 'WARNING' && typeof passed.dispatchedAt === 'number',
    'dispatch should record the handover and keep the warning live',
  );
  assert(passed.dispatchNote === 'Two people on the platform.', 'dispatch should keep the trimmed note');
  assert((await act(second, 'dispatch')).response.status === 409, 'a flag can be handed to dispatch only once');
  const areasDispatched = ((await (await getAreas()).json()) as { areas: Json[] }).areas;
  assert(
    areasDispatched.find((a) => a.id === 'kenanga-stesen')?.warning !== null,
    'the area should stay under warning after the handover',
  );

  const cleared = await act(second, 'clear');
  assert((cleared.body.flag as Json).state === 'CLEARED', 'clear should end a warning');
  assert((await forStation()).length === 0, 'a cleared warning should leave the open list');

  // The help button raises an alert too. Leave it open to prove flags survive a restart.
  await postKiosk('kiosk-4', { action: 'level', level: 'SAFE' });
  await postKiosk('kiosk-4', { action: 'call' });
  flags = await forStation();
  assert(flags.length === 1 && flags[0].reason === 'help', 'a help press should raise an alert');

  const { GET: getEvents } = await import('../app/api/events/route');
  const events = ((await (
    await getEvents(new NextRequest('http://localhost:3000/api/events?limit=50'))
  ).json()) as { events: Json[] }).events;
  assert(
    events.some((e) => e.kind === 'flag' && String(e.text).startsWith('Verified by operator')),
    'every operator decision should be in the record',
  );
  assert(
    events.some((e) => e.kind === 'flag' && String(e.text).startsWith('Handed to dispatch by operator')) &&
      events.some((e) => e.kind === 'flag' && String(e.text).startsWith('Resolved by operator')),
    'the handover and the resolve should be in the record',
  );
}

/** The data must still be there after the server restarts. */
async function verifyStateSurvivesRestart() {
  const before = await getKiosk('kiosk-3');
  // Forget everything held in memory, as a restart would.
  const g = globalThis as Record<string, unknown>;
  delete g.__awas;
  delete g.__awasRef;
  delete g.__awasDb;
  delete g.__awasFlags;

  const after = await getKiosk('kiosk-3');
  assert(after.body.level === 'EVACUATE', 'a device should keep its level across a restart');
  assert(after.body.waterCm === before.body.waterCm, 'a device should keep its water height');
  const history = after.body.history as Json[];
  assert(
    history.some((h) => h.kind === 'level'),
    'the event record should be read back after a restart',
  );
  const one = await getKiosk('kiosk-1');
  assert(one.body.level === 'EVACUATE', 'every device should be restored, not only one');
  const { GET: getFlags } = await import('../app/api/flags/route');
  const flags = ((await (await getFlags()).json()) as { flags: Json[] }).flags;
  assert(
    flags.some((f) => f.siteId === 'stesen-kenanga' && f.reason === 'help'),
    'open flags should be restored after a restart',
  );
}

/** Each kiosk has its own agent, and that agent speaks first when its level rises. */
async function verifyAgentIsPerDevice() {
  const { POST: inviteAgent } = await import('../app/api/invite-agent/route');
  const originalCreateSession = Agent.prototype.createSession;
  const said: { text: string; priority?: string }[] = [];
  let prompt = '';

  Agent.prototype.createSession = (() => ({
    start: async () => 'agent-for-kiosk-2',
    update: async (patch: { llm: { system_messages: { content: string }[] } }) => {
      prompt = patch.llm.system_messages[0].content;
    },
    say: async (text: string, options: { priority?: string }) => {
      said.push({ text, priority: options.priority });
    },
  })) as unknown as typeof Agent.prototype.createSession;

  try {
    const response = await inviteAgent(
      new NextRequest('http://localhost:3000/api/invite-agent', {
        body: JSON.stringify({
          requester_id: 'user-22',
          channel_name: 'channel-kiosk-2',
          device_id: 'kiosk-2',
        }),
        method: 'POST',
      }),
    );
    assert(response.status === 200, 'POST /api/invite-agent should accept a device_id');

    const two = await getKiosk('kiosk-2');
    const one = await getKiosk('kiosk-1');
    assert(two.body.channel === 'channel-kiosk-2', 'the call channel should be saved on that kiosk');
    assert(one.body.channel !== 'channel-kiosk-2', 'another kiosk should not get that channel');

    await postKiosk('kiosk-2', { action: 'level', level: 'WATCH' });
    assert(said.length === 2, 'a rising level should make the agent warn in two languages');
    assert(said[0].priority === 'INTERRUPT', 'the first warning should interrupt');
    assert(said[0].text.startsWith('Amaran'), 'the first warning should be in the kiosk language');
    assert(
      prompt.includes('Pangsapuri Mutiara, Blok B') && prompt.includes('badminton court'),
      "the agent's prompt should come from that site's own plan",
    );
    assert(!prompt.includes('Staircase A is on your left'), "another site's plan should not leak in");

    const unknown = await inviteAgent(
      new NextRequest('http://localhost:3000/api/invite-agent', {
        body: JSON.stringify({ requester_id: 'u', channel_name: 'c', device_id: 'nope' }),
        method: 'POST',
      }),
    );
    assert(unknown.status === 404, 'POST /api/invite-agent should return 404 for an unknown device');
  } finally {
    Agent.prototype.createSession = originalCreateSession;
    const { setSession } = await import('../lib/kiosk-agent');
    const { setChannel } = await import('../lib/flood-state');
    setSession('kiosk-2', null);
    setChannel('kiosk-2', null);
  }
}

async function main() {
  await verifyGenerateAgoraTokenRoute();
  await verifyGenerateAgoraTokenReplacesZeroUid();
  await verifyChatCompletionsMissingEnv();
  await verifyChatCompletionsInvalidJson();
  await verifyChatCompletionsSseDone();
  await verifyLevelDeviceContract();
  await verifyLevelNeedsThreeReadings();
  await verifyLevelRejectsBadInput();
  await verifyDevicesAreSeparate();
  await verifyReadingsAreStored();
  await verifyKioskControlsAndFire();
  await verifyReroutingAcrossDevices();
  await verifyAreasAndSites();
  await verifyFlags();
  await verifyStateSurvivesRestart();
  await verifyAgentIsPerDevice();
  await verifyInviteAgentValidation();
  await verifyInviteAgentSuccess();
  await verifyStopConversationValidation();
  await verifyStopConversationSuccess();

  console.log('API contract checks passed');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const suffix of ['', '-wal', '-shm']) rmSync(`${TEST_DB}${suffix}`, { force: true });
  });
