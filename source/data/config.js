// Raxy-Gaming.PK settings (public: anyone can read this file, so never put secrets here).
// The game server is this site's own address; nothing to set for it.
//
// Voice chat works peer to peer using free public STUN servers. On strict office Wi-Fi or some mobile
// networks a TURN relay may be needed. Add one (e.g. from Cloudflare Calls, Metered or your own coturn):
//   window.MCT_CONFIG = { turn: [{ urls: 'turn:turn.example.com:3478', username: 'user', credential: 'pass' }] };
// TURN details are visible to anyone who opens the site, so use a short-lived or usage-capped TURN account.
window.MCT_CONFIG = {};
