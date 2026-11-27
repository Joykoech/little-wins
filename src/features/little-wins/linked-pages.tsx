import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Check, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppShell, Brand, GoalCard, PageHeading, Progress } from './components';
import { CHALLENGE_DAYS, photos } from './data';
import { useWins } from './store';

// Existing navigation destinations, kept intentionally small during the route repair.
export function SavingsPage() {
  const { goals, amountSaved, savedDays, todaySaved, deposit } = useWins();
  return <AppShell title="Savings">
    <PageHeading title="A little saved, a lot closer" subtitle="Small deposits. A little peace of mind. Bigger possibilities." />
    <section className="surface p-6 mb-7">
      <div className="flex items-center gap-3"><span className="soft-icon tone-sage"><Wallet className="size-5" /></span><h2 className="section-title">365-day savings challenge</h2></div>
      <div className="text-4xl font-semibold mt-6">${amountSaved.toLocaleString()}</div>
      <p className="text-muted-foreground text-xs mt-2 mb-5">Day {savedDays} of {CHALLENGE_DAYS} · saved so far</p>
      <Progress value={Math.round(savedDays / CHALLENGE_DAYS * 100)} />
      <div className="challenge-grid my-6" aria-label="365-day challenge progress">{Array.from({ length: CHALLENGE_DAYS }, (_, i) => <span key={i} title={`Day ${i + 1}${i < savedDays ? ' · Saved' : ''}`} className={`challenge-day ${i < savedDays ? 'saved' : ''}`} />)}</div>
      <Button onClick={deposit} disabled={todaySaved}>{todaySaved ? <><Check />Today’s little deposit is saved</> : 'Save $5 today'}</Button>
    </section>
    <h2 className="section-title mb-4">Your savings goals</h2>
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">{goals.filter(g => g.category === 'Finance').map(g => <GoalCard key={g.id} goal={g} />)}</div>
  </AppShell>;
}

export function MemoriesPage() {
  const { memories } = useWins();
  return <AppShell title="Memories"><PageHeading title="Little moments, lovely memories" subtitle="The stories, the milestones, and the moments worth keeping." />
    <div className="grid sm:grid-cols-2 gap-6">{memories.map(m => <article className="surface overflow-hidden" key={m.id}>
      <img src={m.image} alt={m.title} className="w-full aspect-[3/2] object-cover" />
      <div className="p-5"><span className="badge tone-blush">{m.tag}</span><h2 className="section-title mt-3">{m.title}</h2><p className="text-xs text-muted-foreground leading-relaxed mt-3">{m.note}</p><p className="text-[10px] text-muted-foreground mt-4">{m.date}</p></div>
    </article>)}</div>
  </AppShell>;
}

export function WelcomePage() {
  return <div>
    <header className="flex items-center justify-between gap-4 p-5 sm:px-12 bg-card"><Link to="/"><Brand /></Link><Button asChild variant="outline"><Link to="/login">Log in</Link></Button></header>
    <section className="welcome-hero"><img src={photos.hiking} alt="A winding path through peaceful green countryside" /><div className="px-6 sm:px-16 py-16 max-w-3xl"><h1 className="font-display text-5xl sm:text-6xl">Little Wins</h1><p className="text-xl mt-5">Dream it. Plan it. Achieve it.</p><p className="text-sm leading-loose mt-5 max-w-md">A little space for your goals, your growth, and the people cheering you on. Celebrate your small steps and grow into your biggest dreams.</p><Button asChild className="mt-7" size="lg"><Link to="/">Get started<ArrowUpRight /></Link></Button></div></section>
    <section className="p-8 sm:p-12 flex flex-wrap gap-6 justify-between"><div><h2 className="section-title">Your dreams, in the making</h2><p className="text-muted-foreground text-xs mt-2">A home for your goals and the people beside you.</p></div><div className="flex gap-3"><Button asChild variant="outline"><Link to="/goals">My goals</Link></Button><Button asChild variant="secondary"><Link to="/circles">My Circles</Link></Button></div></section>
  </div>;
}

export function LoginPage() {
  return <div className="min-h-screen bg-card flex flex-col items-center justify-center px-6"><Link to="/" className="mb-10"><Brand /></Link><div className="max-w-sm w-full"><h1 className="page-title">Welcome back</h1><p className="page-subtitle mb-6">Your little world is waiting for you.</p><form className="space-y-4" onSubmit={e => e.preventDefault()}><label className="field">Email address<input type="email" name="email" autoComplete="email" required placeholder="you@example.com" /></label><label className="field">Password<input type="password" name="password" autoComplete="current-password" required minLength={8} placeholder="Your password" /></label><Button type="submit" disabled className="w-full">Log in · Coming soon</Button></form><Button asChild variant="link" className="w-full mt-5"><Link to="/">Explore the sample workspace<ArrowUpRight /></Link></Button></div></div>;
}
