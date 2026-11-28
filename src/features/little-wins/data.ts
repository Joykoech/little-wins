import hikingAsset from '@/assets/hiking.asset.json';
import readingAsset from '@/assets/reading.asset.json';
export const photos = { hiking: hikingAsset.url, reading: readingAsset.url };
export type Tone = 'sage' | 'blush' | 'lavender' | 'honey';
export type Category = 'Personal growth' | 'Wellness' | 'Finance' | 'Adventure' | 'Creativity';
export type Milestone = { id: string; title: string; done: boolean; date: string };
export type Goal = { id: string; title: string; description: string; category: Category; tone: Tone; deadline: string; reward: string; milestones: Milestone[] };
const milestones = (titles: string[], complete: number, date = '2026-12-31'): Milestone[] => titles.map((title, i) => ({ id: `m-${i}`, title, done: i < complete, date }));
export const initialGoals: Goal[] = [
 { id:'read-more', title:'Read 12 books this year', description:'Make a little space for stories, new perspectives, and a slower kind of self-care.', category:'Personal growth', tone:'sage', deadline:'2026-12-31', reward:'A cozy bookstore date', milestones:milestones(['The Mountain Is You','Atomic Habits','The Alchemist','The Midnight Library','Ikigai','Big Magic','The Psychology of Money','Everything I Know About Love','The Comfort Book','A new fiction adventure','A book a friend loves','One final favorite'],8) },
 { id:'mindful-movement', title:'Move with intention', description:'Build a movement routine that feels good, not one that feels like a chore.', category:'Wellness', tone:'blush', deadline:'2026-12-15', reward:'A new yoga mat', milestones:milestones(['Find a movement class I love','Complete my first week','Walk 10,000 steps for 7 days','Try a sunrise yoga session','Build a 30-day movement streak'],3,'2026-11-30') },
 { id:'emergency-fund', title:'Build my emergency fund', description:'Create a little more peace of mind, one thoughtful deposit at a time.', category:'Finance', tone:'lavender', deadline:'2027-03-31', reward:'A well-deserved spa day', milestones:milestones(['Open a dedicated savings account','Save the first KES 50,000','Reach KES 100,000','Reach KES 200,000','Reach KES 300,000'],2,'2026-12-05') },
 { id:'weekend-adventures', title:'Take 5 little adventures', description:'Say yes to a few new places and make memories along the way.', category:'Adventure', tone:'honey', deadline:'2026-12-31', reward:'A weekend by the sea', milestones:milestones(['Explore a new neighborhood','Take a countryside hike','Visit a museum','Plan a solo day trip','Watch the sunrise somewhere new'],3,'2026-12-06') },
 { id:'creative-journal', title:'Start a creative journal', description:'A place for imperfect sketches, honest words and everyday inspiration.', category:'Creativity', tone:'blush', deadline:'2026-12-20', reward:'A beautiful set of watercolors', milestones:milestones(['Pick out a journal','Create my first page','Journal for 7 days','Fill 20 pages'],2) },
 { id:'morning-ritual', title:'Find my morning rhythm', description:'Begin each day with a little care and a lot less scrolling.', category:'Wellness', tone:'sage', deadline:'2026-11-25', reward:'Flowers for myself', milestones:milestones(['Put my phone outside the bedroom','Create a simple morning ritual','Keep it up for 7 days','Celebrate a 14-day streak'],4) },
];
export const goalProgress = (goal: Goal) => goal.milestones.length ? Math.round(goal.milestones.filter(m=>m.done).length / goal.milestones.length * 100) : 0;
export function toggleGoalMilestone(goal: Goal, id: string): Goal { return { ...goal, milestones:goal.milestones.map(m=>m.id===id ? {...m, done:!m.done} : m) }; }
export const CHALLENGE_DAYS = 365;

// ── Time labels for Circles and chat ─────────────────────────
const TONE_NAMES: Tone[] = ['sage', 'blush', 'lavender', 'honey'];
export const asTone = (value: string, fallback: Tone = 'blush'): Tone => (TONE_NAMES as string[]).includes(value) ? value as Tone : fallback;
/** "just now", "5 min ago", "2 hours ago", "3 days ago", then the date. */
export function timeAgo(iso: string, now: Date = new Date()) {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
/** Divider label for a chat day: "Today", "Yesterday", or e.g. "Monday, November 24". */
export function chatDayLabel(iso: string | undefined, now: Date = new Date()) {
  if (!iso) return 'Today';
  const day = dayKey(new Date(iso));
  if (day === dayKey(now)) return 'Today';
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (day === dayKey(yesterday)) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
export const messageTime = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

// ── Savings (Kenyan shillings) ──────────────────────────────
// Daily deposits are kept per calendar day ("2026-11-28" -> 200), so each day can be edited or undone.
export type SavingsLog = Record<string, number>;
// Progress the sample workspace has already made before the days in the log
export const SAVINGS_BASELINE = { days: 148, amount: 14_800 };
// A real account starts from nothing
export const NO_SAVINGS_BASELINE = { days: 0, amount: 0 };
export const SAMPLE_SAVINGS_STREAK = 12;
export const MAX_DAILY_SAVING = 1_000_000;
export const QUICK_SAVE_AMOUNTS = [50, 100, 200, 500];
export const formatKes = (amount: number) => `KES ${amount.toLocaleString('en-KE')}`;
export const dayKey = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Reads what someone typed ("200", "1,500", "KES 300") as whole shillings, or null if it isn't a valid amount. */
export function parseKesAmount(input: string): number | null {
  const cleaned = input.trim().replace(/^kes/i, '').replace(/[,\s]/g, '');
  if (!/^\d+$/.test(cleaned)) return null;
  const amount = Number(cleaned);
  return amount > 0 && amount <= MAX_DAILY_SAVING ? amount : null;
}
/**
 * Consecutive days saved, ending today. If today isn't saved yet the streak is still
 * alive (counted up to yesterday) until the day is over.
 */
export function savingsStreak(log: SavingsLog, today: Date = new Date()) {
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!((log[dayKey(day)] ?? 0) > 0)) day.setDate(day.getDate() - 1);
  let streak = 0;
  while ((log[dayKey(day)] ?? 0) > 0) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}
export function savingsTotals(log: SavingsLog, base = SAVINGS_BASELINE) {
  const amounts = Object.values(log).filter(a => a > 0);
  return { savedDays: base.days + amounts.length, amountSaved: base.amount + amounts.reduce((sum, a) => sum + a, 0) };
}
export const people = [ {name:'Joy',initials:'JK',tone:'sage' as Tone}, {name:'Emma',initials:'EW',tone:'blush' as Tone}, {name:'Sophie',initials:'SL',tone:'lavender' as Tone}, {name:'Mia',initials:'MC',tone:'honey' as Tone} ];
export type Circle = { id:string; name:string; description:string; emoji:string; tone:Tone; members:number; activity:string; goalIds:string[]; inviteCode?:string; role?:string };
// A goal shared into a Circle, as every member sees it (it may belong to someone else)
export type SharedGoal = { id:string; title:string; category:string; tone:Tone; progress:number; owner?:string };
export type CircleMember = { id?:string; name:string; initials?:string; tone?:Tone; role:string };
export const initialCircles: Circle[] = [
 {id:'bloom-together',name:'Bloom Together',description:'Growing into our best selves, one little win at a time.',emoji:'🌷',tone:'blush',members:4,activity:'Emma celebrated a milestone · 20 min ago',goalIds:['read-more','mindful-movement']},
 {id:'the-savings-club',name:'The Savings Club',description:'Big dreams. Small deposits. A little encouragement.',emoji:'🌱',tone:'sage',members:6,activity:'Sophie saved KES 500 today · 1 hour ago',goalIds:['emergency-fund']},
 {id:'weekend-wanderers',name:'Weekend Wanderers',description:'More fresh air, new places, and shared adventures.',emoji:'☀️',tone:'honey',members:3,activity:'Mia shared a new adventure · 2 hours ago',goalIds:['weekend-adventures']},
];
export type Message = {id:string; author:string; text:string; time:string; kind?:'celebration'|'goal'; goalId?:string; reactions?:number; reacted?:boolean; authorId?:string; initials?:string; tone?:Tone; mine?:boolean; createdAt?:string; goal?:SharedGoal; pending?:boolean};
export const sampleMessages: Message[] = [
 {id:'1',author:'Emma',text:'Good morning, lovely people! How are your little goals coming along this week? 🌷',time:'9:12 AM'},
 {id:'2',author:'Sophie',text:'Finally finished my eighth book! I thought I’d never find time, but 10 pages before bed really adds up.',time:'9:15 AM'},
 {id:'3',author:'Sophie',text:'Sophie completed “Read 8 books” 🎉',time:'9:15 AM',kind:'celebration',reactions:3},
 {id:'4',author:'Joy',text:'Ahh, so proud of you! Small steps, big things 💚',time:'9:18 AM'},
 {id:'5',author:'Mia',text:'This is my reminder to pick up my book tonight. You’re all keeping me inspired!',time:'9:21 AM',reactions:2},
 {id:'6',author:'Emma',text:'Move with intention',time:'9:24 AM',kind:'goal',goalId:'mindful-movement'},
 {id:'7',author:'Emma',text:'Who’s up for a little Sunday morning walk? A coffee afterward is obviously part of the plan ☕',time:'9:25 AM'},
];
// Sample chat for each sample Circle (logged-out visitors)
export const initialCircleMessages: Record<string, Message[]> = {'bloom-together':sampleMessages,'the-savings-club':[{id:'s1',author:'Sophie',text:'Another KES 500 tucked away today! Future me will be grateful 🌱',time:'8:45 AM'}],'weekend-wanderers':[{id:'w1',author:'Mia',text:'Anyone up for a countryside walk this weekend? ☀️',time:'10:00 AM'}]};
export type Memory = {id:string; title:string; note:string; date:string; image:string; tag:string};
export const initialMemories: Memory[] = [
 {id:'hike',title:'A little fresh-air therapy',note:'A countryside walk, good company, and a reminder to take the scenic route.',date:'Nov 24, 2026',image:photos.hiking,tag:'Adventure'},
 {id:'book',title:'Eight books. So many new worlds.',note:'Finished my eighth book over a slow Sunday coffee. Proud of this little habit.',date:'Nov 22, 2026',image:photos.reading,tag:'Personal growth'},
];
export const dateLabel = (date:string) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US',{month:'short',day:'numeric'});
