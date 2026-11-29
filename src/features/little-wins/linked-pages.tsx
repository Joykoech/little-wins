import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, Loader2, Pencil, RotateCw, Undo2, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppShell, Brand, GoalCard, PageHeading, Progress } from './components';
import { CHALLENGE_DAYS, MAX_DAILY_SAVING, QUICK_SAVE_AMOUNTS, formatKes, parseKesAmount, photos } from './data';
import { useWins } from './store';

// Existing navigation destinations, kept intentionally small during the route repair.
export function SavingsPage() {
  const { goals, amountSaved, savedDays } = useWins();
  return <AppShell title="Savings">
    <PageHeading title="A little saved, a lot closer" subtitle="Small deposits. A little peace of mind. Bigger possibilities." />
    <section className="surface p-6 mb-7">
      <div className="flex items-center gap-3"><span className="soft-icon tone-sage"><Wallet className="size-5" /></span><h2 className="section-title">365-day savings challenge</h2></div>
      <div className="text-4xl font-semibold mt-6"><span className="text-lg text-muted-foreground font-medium mr-2">KES</span>{amountSaved.toLocaleString('en-KE')}</div>
      <p className="text-muted-foreground text-xs mt-2 mb-5">Day {savedDays} of {CHALLENGE_DAYS} · saved so far</p>
      <Progress value={Math.round(savedDays / CHALLENGE_DAYS * 100)} />
      <div className="challenge-grid my-6" aria-label="365-day challenge progress">{Array.from({ length: CHALLENGE_DAYS }, (_, i) => <span key={i} title={`Day ${i + 1}${i < savedDays ? ' · Saved' : ''}`} className={`challenge-day ${i < savedDays ? 'saved' : ''}`} />)}</div>
      <TodaySaving />
    </section>
    <h2 className="section-title mb-4">Your savings goals</h2>
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">{goals.filter(g => g.category === 'Finance').map(g => <GoalCard key={g.id} goal={g} />)}</div>
  </AppShell>;
}

// "Today I saved ___ KES": choose any amount, then edit or undo it for the rest of the day
export function TodaySaving() {
  const { todayAmount, saveToday, undoToday, savingsStatus, savingsError, reloadSavings } = useWins();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (savingsStatus === 'loading') {
    return <p role="status" className="flex items-center gap-2 rounded-lg bg-muted p-4 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading your savings…</p>;
  }
  if (savingsStatus === 'error') {
    return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-muted p-4"><p className="text-xs flex-1 min-w-48">We couldn’t load your savings. {savingsError}</p><Button size="sm" variant="outline" onClick={reloadSavings}><RotateCw />Try again</Button></div>;
  }

  if (todayAmount !== null && !editing) {
    return <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted p-4">
      <span className="soft-icon tone-sage"><Check className="size-4" /></span>
      <p className="text-sm flex-1 min-w-40">Today you saved <strong>{formatKes(todayAmount)}</strong>. A little win! 🌱</p>
      <Button variant="outline" size="sm" onClick={() => { setValue(String(todayAmount)); setError(null); setEditing(true); }}><Pencil />Edit</Button>
      <Button variant="ghost" size="sm" onClick={undoToday}><Undo2 />Undo</Button>
    </div>;
  }

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const amount = parseKesAmount(value);
    if (amount === null) { setError(`Enter a whole amount between KES 1 and ${formatKes(MAX_DAILY_SAVING)}.`); return; }
    saveToday(amount);
    setEditing(false);
    setError(null);
  };

  return <form onSubmit={submit} className="rounded-lg bg-muted p-4 space-y-3" noValidate>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor="today-saving">Today I saved</label>
      <input id="today-saving" inputMode="numeric" autoComplete="off" placeholder="e.g. 200" value={value} onChange={e => { setValue(e.target.value); setError(null); }} aria-invalid={error ? true : undefined} aria-describedby={error ? 'today-saving-error' : undefined} className="w-28 rounded-md border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary" />
      <span>KES</span>
      <Button type="submit" size="sm" className="ml-auto">{editing ? 'Update' : 'Save'}</Button>
      {editing && <Button type="button" variant="ghost" size="sm" onClick={() => { setEditing(false); setError(null); }}>Cancel</Button>}
    </div>
    <div className="flex flex-wrap gap-2" aria-label="Quick amounts">{QUICK_SAVE_AMOUNTS.map(a => <Button key={a} type="button" variant="outline" size="sm" className="h-7 text-xs" aria-pressed={value === String(a)} onClick={() => { setValue(String(a)); setError(null); }}>{a.toLocaleString('en-KE')}</Button>)}</div>
    {error && <p id="today-saving-error" role="alert" className="text-xs text-destructive">{error}</p>}
  </form>;
}

export function WelcomePage() {
  return <div>
    <header className="flex items-center justify-between gap-4 p-5 sm:px-12 bg-card"><Link to="/"><Brand /></Link><Button asChild variant="outline"><Link to="/login">Log in</Link></Button></header>
    <section className="welcome-hero"><img src={photos.hiking} alt="A winding path through peaceful green countryside" /><div className="px-6 sm:px-16 py-16 max-w-3xl"><h1 className="font-display text-5xl sm:text-6xl">Little Wins</h1><p className="text-xl mt-5">Dream it. Plan it. Achieve it.</p><p className="text-sm leading-loose mt-5 max-w-md">A little space for your goals, your growth, and the people cheering you on. Celebrate your small steps and grow into your biggest dreams.</p><Button asChild className="mt-7" size="lg"><Link to="/signup">Get started<ArrowUpRight /></Link></Button></div></section>
    <section className="p-8 sm:p-12 flex flex-wrap gap-6 justify-between"><div><h2 className="section-title">Your dreams, in the making</h2><p className="text-muted-foreground text-xs mt-2">A home for your goals and the people beside you.</p></div><div className="flex gap-3"><Button asChild variant="outline"><Link to="/login">Log in</Link></Button><Button asChild variant="secondary"><Link to="/signup">Create an account</Link></Button></div></section>
  </div>;
}
