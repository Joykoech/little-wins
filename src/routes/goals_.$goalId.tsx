import { createFileRoute } from '@tanstack/react-router';
import { GoalDetails } from '@/features/little-wins/goal-pages';
import { initialGoals } from '@/features/little-wins/data';
import { pageHead } from '@/features/little-wins/page-head';

export const Route = createFileRoute('/goals_/$goalId')({
  head: ({ params }) => pageHead(initialGoals.find(item => item.id === params.goalId)?.title ?? 'Goal details', 'Track your milestones, progress, and the reward at your goal’s finish line.'),
  component: DetailPage,
});
function DetailPage() {
  const { goalId } = Route.useParams();
  return <GoalDetails goalId={goalId} />;
}
