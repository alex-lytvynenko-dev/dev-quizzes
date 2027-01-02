// The subjects of the Hacking deck, in the order of the deck; the last is the joker. A quiz takes a
// card with `deck: '<key>'` in its site.js. The pictures are drawn by hacking.js and written by build.js.
export const deck = [
  ['recon', 'A', 'Reconnaissance'], ['web', '2', 'Web Exploitation'], ['network', '3', 'Network Attacks'],
  ['identity', '4', 'Identity Attacks'], ['privesc', '5', 'Privilege Escalation'], ['social', '6', 'Social Engineering'],
  ['cloud', '7', 'Cloud Attacks'], ['detection', '8', 'Detection and Forensics'], ['malware', '9', 'Malware and Ransomware'],
  ['supply', '10', 'Supply Chain'], ['crypto', 'J', 'Cryptography Attacks'], ['binary', 'Q', 'Binary Exploitation'],
  ['ai', 'K', 'Attacks on AI'], ['history', 'JOKER', 'History of Hacking'],
].map(([key, rank, name]) => ({ key, rank, name }));

// A face-up card: the picture, and its name as real text over the lower part.
export function cardHtml(key, say = (t) => t) {
  const card = deck.find((c) => c.key === key);
  if (!card) throw new Error(`No Hacking card "${key}"`);
  return `<span class="hcard"><img src="/cards/hacking/${key}.svg" width="500" height="700" alt=""><span class="hname">${say(card.name)}</span></span>`;
}
