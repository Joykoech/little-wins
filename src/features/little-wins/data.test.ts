import {describe,it,expect} from 'vitest';
import {CHALLENGE_DAYS,initialGoals,initialCircles,sampleMessages,goalProgress,toggleGoalMilestone} from './data';
describe('Little Wins goals',()=>{
 it('reflects completed milestones in progress',()=>{const goal=initialGoals.find(g=>g.id==='mindful-movement');if(!goal)throw new Error('Sample goal missing');expect(goalProgress(goal)).toBe(60);expect(goalProgress(toggleGoalMilestone(goal,'m-3'))).toBe(80);});
 it('allows a completed milestone to be unchecked',()=>{const goal=initialGoals.find(g=>g.id==='mindful-movement');if(!goal)throw new Error('Sample goal missing');expect(goalProgress(toggleGoalMilestone(goal,'m-0'))).toBe(40);});
 it('celebrates only when all milestones are completed',()=>{const goal=initialGoals.find(g=>g.id==='mindful-movement');if(!goal)throw new Error('Sample goal missing');const almost=toggleGoalMilestone(goal,'m-3');expect(goalProgress(almost)).toBe(80);expect(goalProgress(toggleGoalMilestone(almost,'m-4'))).toBe(100);});
 it('includes exactly 365 days in the savings challenge',()=>{expect(CHALLENGE_DAYS).toBe(365);expect(Array.from({length:CHALLENGE_DAYS})).toHaveLength(365);});
 it('links each Circle shared goal to an existing goal',()=>{for(const circle of initialCircles){for(const id of circle.goalIds){expect(initialGoals.some(goal=>goal.id===id)).toBe(true);}}});
 it('links the shared chat activity to the movement goal',()=>{const activity=sampleMessages.find(m=>m.kind==='goal');expect(activity?.goalId).toBe('mindful-movement');expect(initialGoals.find(g=>g.id===activity?.goalId)?.title).toBe('Move with intention');});
});
