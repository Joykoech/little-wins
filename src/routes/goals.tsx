import { createFileRoute } from '@tanstack/react-router';
import { GoalsPage } from '@/features/little-wins/goal-pages';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/goals')({
  head: () => pageHead('My Goals', 'Find your goals, track milestones, and celebrate your progress.'),
  component: GoalsPage,
});
