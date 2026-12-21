// FamilySearch film numbers and access wording, without the network client, so checks can load them cheaply.

export const dgsNum = d => { const s = String(d).replace(/\D/g, ''); return s.length < 9 ? s.padStart(9, '0') : s; };
export const filmId = d => String(d).replace(/\D/g, '').replace(/^0+/, '');

// Access levels, worded for the coverage file's "Not online" Access column so they can be searched.
export const ACCESS = {
  open: 'Open online',
  affiliate: 'Affiliate library OK',
  centerOrMember: 'FamilySearch Center or member',
  center: 'FamilySearch Center only',
  member: 'Church member only',
  staff: 'Staff only',
};
export const NOT_AN_ANSWER = {
  firewall: "blocked by FamilySearch's firewall (not an access answer)",
  signedOut: 'signed-out answer; token not accepted (not an access answer)',
};
