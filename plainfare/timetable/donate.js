// Fill these in to open donations. Use only public details here: never a private key or recovery phrase.
export const DONATE = {
  who: '',      // the person or organisation receiving the money, shown to donors
  wallet: '',   // public wallet address
  network: '',  // for example 'Bitcoin' or 'Ethereum'. Coins sent on the wrong network are lost
  card: '',     // https link to a card donation page
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
export function donateBox(d) {
  const wallet = d.wallet && d.network, card = /^https:\/\//.test(d.card);
  if (!d.who || !(wallet || card)) return '<h3>Donations aren\'t open yet</h3><p>We\'ll open them once we can show who receives the money and exactly what it pays for.</p>';
  return `<h3>Chip in</h3><p>Donations go to ${esc(d.who)}.</p>`
    + (card ? `<a class="pay" href="${esc(d.card)}">Donate by card</a>` : '')
    + (wallet ? `<p><strong>${esc(d.network)} wallet.</strong> Send only on the ${esc(d.network)} network, or the money will be lost.</p><code id="addr">${esc(d.wallet)}</code><button type="button" id="copy">Copy address</button>` : '');
}
