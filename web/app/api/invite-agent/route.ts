import { NextRequest, NextResponse } from 'next/server';
import {
  AgoraClient,
  Agent,
  AmazonBedrock,
  AresSTT,
  Area,
  DeepgramSTT,
  ExpiresIn,
  MiniMaxTTS,
  OpenAI,
} from 'agora-agents';
import { ClientStartRequest, AgentResponse } from '@/types/conversation';
import { DEFAULT_AGENT_UID } from '@/lib/agora';
import { resolveDevice } from '@/lib/api';
import { setChannel, snapshot } from '@/lib/flood-state';
import { buildPrompt, openingLine, setSession } from '@/lib/kiosk-agent';

// agentUid identifies the AI in the RTC channel and shares its default with the client.
const agentUid = String(DEFAULT_AGENT_UID);

const FAILURE = 'Sila tunggu sebentar. Please wait a moment.';

// Languages for Agora's ARES speech recogniser. Override with KIOSK_ASR_LANGUAGES.
const ASR_LANGUAGES = process.env.KIOSK_ASR_LANGUAGES ?? 'ms-MY,en-US,zh-CN,ta-IN';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/** Amazon Bedrock when AWS keys are set, otherwise Agora's built-in OpenAI preset. */
function buildLlm(greetingText: string) {
  const accessKey = process.env.NEXT_AWS_ACCESS_KEY_ID;
  const secretKey = process.env.NEXT_AWS_SECRET_ACCESS_KEY;
  if (accessKey && secretKey) {
    return new AmazonBedrock({
      accessKey,
      secretKey,
      region: process.env.NEXT_AWS_REGION ?? 'us-east-1',
      model: process.env.NEXT_BEDROCK_MODEL ?? 'us.amazon.nova-pro-v1:0',
      greetingMessage: greetingText,
      failureMessage: FAILURE,
      maxHistory: 15,
      maxTokens: 300,
      temperature: 0.4,
    });
  }
  return new OpenAI({
    model: 'gpt-4o-mini',
    greetingMessage: greetingText,
    failureMessage: FAILURE,
    maxHistory: 15,
    params: { max_tokens: 300, temperature: 0.4, top_p: 0.95 },
  });
}

function buildAgent(client: AgoraClient, multilingual: boolean, deviceId: string) {
  const greetingText = openingLine(deviceId);
  // Place names the recogniser should expect to hear at this kiosk.
  const placeNames = snapshot(deviceId).areas.map((a) => a.name.replace(/^(Taman|Kampung|Kawasan|Pusat Bandar) /, ''));
  return new Agent({
    client,
    instructions: buildPrompt(deviceId),
    greeting: greetingText,
    failureMessage: FAILURE,
    maxHistory: 50,
    // Several ASR languages need VAD mode for end of speech.
    turnDetection: {
      config: {
        speech_threshold: 0.5,
        start_of_speech: {
          mode: 'vad',
          vad_config: { interrupt_duration_ms: 160, prefix_padding_ms: 300 },
        },
        end_of_speech: {
          mode: 'vad',
          vad_config: { silence_duration_ms: 600 },
        },
      },
    },
    advancedFeatures: { enable_rtm: true, enable_tools: true },
    parameters: {
      audio_scenario: 'chorus',
      data_channel: 'rtm',
      enable_error_message: true,
      enable_metrics: true,
    },
  })
    .withStt(
      multilingual
        ? new AresSTT({
            keywords: ['banjir', 'kebakaran', 'pindah', 'pusat pemindahan', ...placeNames],
            additionalParams: { language: ASR_LANGUAGES },
          })
        : new DeepgramSTT({ model: 'nova-3', language: 'en' }),
    )
    .withLlm(buildLlm(greetingText))
    .withTts(
      new MiniMaxTTS({
        model: 'speech_2_6_turbo',
        voiceId: process.env.KIOSK_TTS_VOICE ?? 'English_captivating_female1',
      }),
    );
}

export async function POST(request: NextRequest) {
  try {
    const body: ClientStartRequest = await request.json();
    const { requester_id, channel_name } = body;

    // Which kiosk this agent speaks for. Without device_id it is the default device.
    const found = await resolveDevice(request, body);
    if ('response' in found) return found.response;
    const { deviceId } = found;

    const appId = requireEnv('NEXT_PUBLIC_AGORA_APP_ID');
    const appCertificate = requireEnv('NEXT_AGORA_APP_CERTIFICATE');

    if (!channel_name || !requester_id) {
      return NextResponse.json(
        { error: 'channel_name and requester_id are required' },
        { status: 400 },
      );
    }

    // Asia-Pacific region: the kiosk and its users are in Malaysia.
    const client = new AgoraClient({ area: Area.AP, appId, appCertificate });

    const startSession = async (multilingual: boolean) => {
      const session = buildAgent(client, multilingual, deviceId).createSession({
        channel: channel_name,
        agentUid,
        remoteUids: [requester_id],
        idleTimeout: 0, // a kiosk never times out
        expiresIn: ExpiresIn.hours(2),
        debug: false,
      });
      const agentId = await session.start();
      return { session, agentId };
    };

    // Try the multilingual recogniser first; fall back to English so the demo still runs.
    let started;
    try {
      started = await startSession(process.env.KIOSK_ASR !== 'deepgram');
    } catch (err) {
      console.error('[invite-agent] multilingual start failed, falling back to English ASR:', err);
      started = await startSession(false);
    }

    setSession(deviceId, started.session, started.agentId);
    setChannel(deviceId, channel_name);

    return NextResponse.json({
      agent_id: started.agentId,
      create_ts: Math.floor(Date.now() / 1000),
      state: 'RUNNING',
    } as AgentResponse);
  } catch (error) {
    console.error('Error starting conversation:', error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to start conversation',
      },
      { status: 500 },
    );
  }
}
