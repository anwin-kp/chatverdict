// A fictional demo chat so people can try the app without uploading anything.
const lines = [
  ['2025-03-02 21:04', 'Maya', 'ok so random question'],
  ['2025-03-02 21:04', 'Maya', 'do you still have my hoodie 👀'],
  ['2025-03-02 21:47', 'Leo', 'which one'],
  ['2025-03-02 21:47', 'Maya', 'THE grey one. the one you "borrowed" in november'],
  ['2025-03-02 21:52', 'Leo', 'never heard of it'],
  ['2025-03-02 21:52', 'Maya', 'leo 😭'],
  ['2025-03-02 22:30', 'Leo', 'fine its here. its mine now though. emotional custody'],
  ['2025-03-02 22:31', 'Maya', 'emotional custody 💀 i hate you'],
  ['2025-03-05 08:12', 'Maya', 'good morning!! big presentation today wish me luck 🍀'],
  ['2025-03-05 12:40', 'Leo', 'good luck'],
  ['2025-03-05 12:41', 'Maya', 'it was at 10 but thanks 🙃'],
  ['2025-03-05 12:55', 'Leo', 'how did it go then'],
  ['2025-03-05 12:56', 'Maya', 'SO well. my manager said it was the clearest deck she has seen all quarter'],
  ['2025-03-05 12:56', 'Maya', 'i practised like 6 times last night lol'],
  ['2025-03-05 13:30', 'Leo', 'told you youd be fine'],
  ['2025-03-05 13:31', 'Maya', 'you literally did not tell me that'],
  ['2025-03-05 13:31', 'Leo', 'i thought it very loudly'],
  ['2025-03-14 23:58', 'Maya', 'are you awake'],
  ['2025-03-15 00:20', 'Maya', 'nvm'],
  ['2025-03-15 09:03', 'Leo', 'was asleep. whats up'],
  ['2025-03-15 09:10', 'Maya', 'nothing just couldnt sleep. thinking about whether to take the bangalore offer'],
  ['2025-03-15 09:42', 'Leo', 'wait what offer'],
  ['2025-03-15 09:43', 'Maya', 'i told you about it last week??'],
  ['2025-03-15 09:50', 'Leo', 'oh right. the startup one'],
  ['2025-03-15 09:51', 'Leo', 'honestly take it. you would be great there'],
  ['2025-03-15 09:51', 'Leo', 'and i will visit. for the hoodie handover'],
  ['2025-03-15 09:52', 'Maya', '🥹🥹'],
  ['2025-04-20 19:00', 'Leo', 'bangalore weather update pls'],
  ['2025-04-20 19:01', 'Maya', 'RAINING. every day at 4pm like a cron job'],
  ['2025-04-20 19:02', 'Leo', 'nerd'],
  ['2025-04-20 19:02', 'Leo', 'miss you though'],
  ['2025-04-20 19:03', 'Maya', 'wait did leo just say a feeling'],
  ['2025-04-20 19:03', 'Leo', 'deleting this app'],
  ['2025-04-20 19:04', 'Maya', 'miss you too 🫶 come visit'],
  ['2025-04-20 19:20', 'Leo', 'booked a ticket for may 10'],
  ['2025-04-20 19:20', 'Maya', 'WAIT REALLY'],
  ['2025-04-20 19:21', 'Leo', 'bringing the hoodie. partial custody'],
  ['2025-05-11 01:14', 'Maya', 'best weekend. thank you for coming'],
  ['2025-05-11 01:16', 'Leo', 'already planning the next one'],
  ['2025-05-11 01:16', 'Leo', 'you can keep the hoodie btw'],
]

const fmt = (s) => {
  const [d, t] = s.split(' ')
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y.slice(2)}, ${t}`
}

export const SAMPLE_CHAT = lines.map(([t, who, msg]) => `${fmt(t)} - ${who}: ${msg}`).join('\n')
