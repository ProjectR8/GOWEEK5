// The same person keeps their colour across lists, filters and account themes.
const tones = [
  ['#414855','#242933'], ['#344b61','#1c293b'], ['#49415f','#292338'],
  ['#30504f','#192e32'], ['#59404b','#32232d'], ['#534a3f','#302c28'],
  ['#3b4e43','#222f2d'], ['#394363','#212640'],
] as const;

export function avatarTone(uid: string, photo?: string | null) {
  if (photo) return undefined;
  let index = 0;
  for (const char of uid) index = (Math.imul(index, 31) + char.charCodeAt(0)) >>> 0;
  const [light, dark] = tones[index % tones.length];
  return {background: `linear-gradient(145deg,${light},${dark})`, color:'#f1f3f7'};
}
