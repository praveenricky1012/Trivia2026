// M&C Trivia settings.
// Option A (always-on backend): after deploying the Cloudflare Worker, paste its address here, e.g.
//   window.MCT_CONFIG = { server: 'https://mc-trivia.your-name.workers.dev' };
// Leave server as null to use the free public relays (Option B). Both keep the quiz running on its own.
//
// Voice chat works peer to peer using free public STUN servers. On strict office Wi-Fi or some mobile
// networks a TURN relay may be needed. Add one (e.g. from Cloudflare Calls, Twilio, Metered or your own coturn):
//   window.MCT_CONFIG = { server: null, turn: [{ urls: 'turn:turn.example.com:3478', username: 'user', credential: 'pass' }] };
// TURN details are visible to anyone who opens the site, so use a short-lived or usage-capped TURN account.
window.MCT_CONFIG = { server: null };
