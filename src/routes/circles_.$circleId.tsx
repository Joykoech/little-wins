import { createFileRoute } from '@tanstack/react-router';
import { CircleChat } from '@/features/little-wins/circle-pages';
import { initialCircles } from '@/features/little-wins/data';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/circles_/$circleId')({
  head: ({ params }) => pageHead(initialCircles.find(item => item.id === params.circleId)?.name ?? 'Circle chat', 'Share updates, celebrate milestones, and cheer on your private Circle.'),
  component: DetailPage,
});
function DetailPage() {
  const { circleId } = Route.useParams();
  return <CircleChat circleId={circleId} />;
}
