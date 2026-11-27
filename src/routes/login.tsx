import { createFileRoute } from '@tanstack/react-router';
import { LoginPage } from '@/features/little-wins/linked-pages';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/login')({
  head: () => pageHead('Welcome back', 'Return to your Little Wins workspace and personal goals.'),
  component: LoginPage,
});
