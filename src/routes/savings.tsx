import { createFileRoute } from '@tanstack/react-router';
import { SavingsPage } from '@/features/little-wins/linked-pages';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/savings')({
  head: () => pageHead('Savings', 'Follow your savings goals and 365-day savings challenge.'),
  component: SavingsPage,
});
