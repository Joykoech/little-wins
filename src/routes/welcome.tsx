import { createFileRoute } from '@tanstack/react-router';
import { WelcomePage } from '@/features/little-wins/linked-pages';
import { pageHead } from '@/features/little-wins/page-head';
import { photos } from '@/features/little-wins/data';

export const Route = createFileRoute('/welcome')({
  head: () => pageHead('Dream it. Plan it. Achieve it.', 'Little Wins helps you grow your goals and celebrate achievements with friends.', photos.hiking),
  component: WelcomePage,
});
