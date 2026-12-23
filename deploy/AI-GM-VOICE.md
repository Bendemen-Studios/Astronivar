# AI Game Master voice — v0.23.0

Play Table and the fullscreen table now use the same persistent campaign AI GM as
Autonomous Galaxy. Existing campaigns default to English; a GM can change the
language. Automatic mode and current campaign entitlement are still required.
Switch to Manual mode in campaign settings for human GM takeover.

## VPS setup (Ubuntu 24.04, Node 22, MariaDB 10.11)

Update after backing up the database and .env. Run the existing migration
command to add the two language columns. No existing data is dropped. Keep
the existing Ollama configuration and locally installed story model.

Text works without new voice dependencies. For local voice, install Piper
and faster-whisper into a dedicated Python virtual environment (not globally):

    sudo apt install python3-venv
    sudo mkdir -p /opt/astronivar-voice/models
    sudo python3 -m venv /opt/astronivar-voice
    sudo /opt/astronivar-voice/bin/pip install piper-tts faster-whisper

Obtain compatible Dutch and English Piper ONNX voices with their adjacent
.onnx.json config files from the Piper voice distribution. Check each voice's
license before use. Place them in the models directory and set the actual
absolute paths in your existing .env, for example:

    AI_GM_PIPER_BIN=/opt/astronivar-voice/bin/piper
    AI_GM_PIPER_NL_MODEL=/opt/astronivar-voice/models/nl_NL-voice.onnx
    AI_GM_PIPER_EN_MODEL=/opt/astronivar-voice/models/en_US-voice.onnx
    AI_GM_WHISPER_PYTHON=/opt/astronivar-voice/bin/python
    AI_GM_WHISPER_MODEL=/opt/astronivar-voice/models/whisper-small

Only set the two Whisper variables if the local model is installed. Ensure the application
service user has read access and can execute the Piper binary.

For optional Whisper transcription, download a compatible multilingual
CTranslate2 faster-whisper model to a local directory, e.g.
`/opt/astronivar-voice/models/whisper-small`. Set AI_GM_WHISPER_PYTHON and
AI_GM_WHISPER_MODEL to the actual paths. The worker runs from the application
working directory. It only accepts a local model directory and never downloads
a model on demand. Otherwise, transcription uses the existing configured local
Ollama audio endpoint, which must support the transcription API.

Restart the PM2 application once configured. Use the existing HTTPS origin,
`https://astronivar.com`; TURN settings remain unchanged.

## Functional checks
- Sign in as GM, choose an eligible automatic campaign, create an active
  character, open Play Table, choose Dutch or English and submit a text action.
- Enable the spoken response option or click Play narration. Each client
  controls its own audio playback. Browsers may require a playback gesture.
- Consent to microphone capture, record a short utterance, review its
  transcription and submit. No raw microphone audio is retained by Astronivar.
  Use headphones when the WebRTC room is connected; do not capture other players.
- Join from a second browser and confirm shared turns and language.
- Switch to manual mode and confirm AI generation is unavailable.
- Check requests are limited to one pending turn and ten seconds between turns,
  and that unrelated characters cannot submit actions for someone else.

The new UI does not automatically change game stats, credits, combat or dice
results. It suggests checks; use the existing Play Table dice controls for
authoritative physical or digital rolls. Player voting remains in the existing
Autonomous Galaxy module. No new subscription entitlement rules are introduced.
