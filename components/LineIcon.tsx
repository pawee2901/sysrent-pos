/**
 * ไอคอนเส้นแบบมืออาชีพ แทนอีโมจิในกล่องจุดเด่น / ตัวเลขเด่น / แถบความมั่นใจ
 * อีโมจิที่รู้จัก = วาดเป็นไอคอนเส้น (สีตามสีร้าน) · ไม่รู้จัก = แสดงอีโมจิเดิม
 */
const PATHS: Record<string, string> = {
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4.5-6.5',
  box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
  lock: 'M6 11h12v10H6zM9 11V8a3 3 0 0 1 6 0v3',
  shield: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6zM9 12l2 2 4-4',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2',
  support: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6',
  game: 'M6 9h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-1a4 4 0 0 1 4-4zM7 11v3M5.5 12.5h3M15.5 12h.01M17.5 13.5h.01',
  diamond: 'M6 3h12l4 6-10 12L2 9zM2 9h20M12 21 8 9l4-6 4 6z',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  rocket: 'M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M9 15l-3-3c1.5-4 5-9 13-9 0 8-5 11.5-9 13zM15 9h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  phone: 'M7 2h10v20H7zM11 18h2',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8c-2-3.5-6-3.5-6-1s4 1 6 1c2 0 6 1.5 6-1s-4-2.5-6 1',
  flame: 'M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8 0 4 3 7 7 7z',
  heart: 'M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z',
  thumb: 'M7 10v11H3V10zM7 10l4-7c1.7 0 3 1.3 3 3v3h5.5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.1 21H7',
  truck: 'M2 6h12v10H2zM14 10h4l4 4v2h-8M6.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  tag: 'M3 12V3h9l9 9-9 9zM7.5 7.5h.01',
  card: 'M2 6h20v12H2zM2 10h20M6 15h4',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6v4',
  play: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 8.5v7l6-3.5z',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
};
const EMOJI: Record<string, keyof typeof PATHS> = {
  '👥': 'users', '👤': 'users', '🧑‍🤝‍🧑': 'users', '📦': 'box', '🛍️': 'box', '⭐': 'star', '🌟': 'star', '✨': 'star', '⚡': 'bolt',
  '🔒': 'lock', '🔐': 'lock', '🛡️': 'shield', '🛡': 'shield', '💬': 'chat', '🗨️': 'chat', '🔁': 'repeat', '♻️': 'repeat', '💰': 'coin', '💵': 'coin', '🪙': 'coin',
  '🛟': 'support', '🎧': 'support', '🎮': 'game', '🕹️': 'game', '💎': 'diamond', '✅': 'check', '✔️': 'check', '☑️': 'check', '🚀': 'rocket',
  '⏰': 'clock', '⏱️': 'clock', '🕐': 'clock', '⌛': 'clock', '📱': 'phone', '📲': 'phone', '🎁': 'gift', '🔥': 'flame', '❤️': 'heart', '💖': 'heart', '💗': 'heart',
  '👍': 'thumb', '🚚': 'truck', '🏷️': 'tag', '💳': 'card', '🏆': 'trophy', '🥇': 'trophy', '🎬': 'play', '▶️': 'play', '📺': 'play', '🎵': 'music', '🎶': 'music',
  '🌐': 'globe', '😊': 'smile', '😍': 'smile', '🙂': 'smile', '📧': 'mail', '✉️': 'mail',
};

export function LineIcon({ icon, size = 24 }: { icon: string; size?: number }) {
  const k = EMOJI[icon.trim()] ?? EMOJI[icon.trim().replace(/️/g, '')];
  if (!k) return <>{icon}</>;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[k]} />
    </svg>
  );
}
