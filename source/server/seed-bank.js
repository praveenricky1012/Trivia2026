// One-time seed for the organiser's question store. After the first deploy has copied these questions into
// Cloudflare storage, this file becomes `export default null;` and the bank leaves the repository.
import BANK from '../data/quiz_bank.json';
export default BANK;
