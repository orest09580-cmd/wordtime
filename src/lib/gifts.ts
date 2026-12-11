// Gifts from Baba Zina. Same rotation as claim_calendar on the server; days follow UTC like the server does.
export function giftOfDay(day: number) {
  if (day === 7) return { kind: 'case_normal', icon: '📦', key: 'r_case_normal', isCase: true };
  if (day === 14 || day === 21) return { kind: 'case_stylish', icon: '🧺', key: 'r_case_stylish', isCase: true };
  if (day === 28 || day === 30 || day === 31) return { kind: 'case_premium', icon: '🥧', key: 'r_case_premium', isCase: true };
  if (day % 2 === 1) return { kind: 'power', icon: '🥤', key: 'reward_drinks', isCase: false };
  return { kind: 'coins', icon: '⏳', key: 'reward_time', isCase: false };
}
