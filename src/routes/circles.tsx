import { createFileRoute } from '@tanstack/react-router';
import { CirclesPage } from '@/features/little-wins/circle-pages';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/circles')({
  head: () => pageHead('My Circles', 'Private accountability Circles for shared dreams and little wins.'),
  component: CirclesPage,
});
