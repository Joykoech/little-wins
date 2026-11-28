import { createFileRoute } from '@tanstack/react-router';
import { SignupPage } from '@/features/little-wins/auth-pages';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/signup')({
  head: () => pageHead('Create your account', 'Start a Little Wins account for your goals, savings and Circles.'),
  component: SignupPage,
});
