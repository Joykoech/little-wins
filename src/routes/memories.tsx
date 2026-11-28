import { createFileRoute } from '@tanstack/react-router';
import { MemoriesPage } from '@/features/little-wins/memory-pages';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/memories')({
  head: () => pageHead('Memories', 'A personal journal of achievement memories and meaningful little moments.'),
  component: MemoriesPage,
});
