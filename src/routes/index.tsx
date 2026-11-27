import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/features/little-wins/dashboard';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/')({
  head: () => pageHead('Overview', 'Your goals, milestones, memories, and Circles in one little workspace.'),
  component: Dashboard,
});
