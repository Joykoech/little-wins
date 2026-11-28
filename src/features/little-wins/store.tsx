import {createContext,useContext,useState,type ReactNode} from 'react';
import {initialCircles,initialMemories,sampleMessages,type Goal,type Circle,type Memory,type Message} from './data';
import {useGoalSync,type GoalsStatus} from './goal-sync';
import {useSavingsSync,type SavingsStatus} from './savings-sync';
type Store = {goals:Goal[];goalsStatus:GoalsStatus;goalsError:string|null;reloadGoals:()=>void;saveGoal:(goal:Goal)=>void;toggleMilestone:(goalId:string,milestoneId:string)=>void;deleteGoal:(goalId:string)=>void;circles:Circle[];addCircle:(circle:Circle)=>void;messages:Record<string,Message[]>;sendMessage:(circleId:string,text:string)=>void;reactToMessage:(circleId:string,id:string)=>void;memories:Memory[];addMemory:(memory:Memory)=>void;updateMemory:(id:string,changes:Partial<Omit<Memory,'id'>>)=>void;savedDays:number;amountSaved:number;savingsStreak:number;todayAmount:number|null;saveToday:(amount:number)=>void;undoToday:()=>void;savingsStatus:SavingsStatus;savingsError:string|null;reloadSavings:()=>void;notificationRead:boolean;markRead:()=>void};
const Context = createContext<Store|null>(null);
export function WinsProvider({children}:{children:ReactNode}) {
 // Goals come from the API when logged in, or the sample workspace otherwise (see goal-sync.ts)
 const goalState=useGoalSync(); const [circles,setCircles]=useState(initialCircles);
 const [messages,setMessages]=useState<Record<string,Message[]>>({'bloom-together':sampleMessages,'the-savings-club':[{id:'s1',author:'Sophie',text:'Another KES 500 tucked away today! Future me will be grateful 🌱',time:'8:45 AM'}],'weekend-wanderers':[{id:'w1',author:'Mia',text:'Anyone up for a countryside walk this weekend? ☀️',time:'10:00 AM'}]});
 const [memories,setMemories]=useState(initialMemories); // Savings are saved to the account when logged in (see savings-sync.ts)
 const savingsState=useSavingsSync(); const [notificationRead,setNotificationRead]=useState(false);
 const value:Store={...goalState,circles,addCircle:circle=>setCircles(prev=>[...prev,circle]),messages,sendMessage:(cid,text)=>setMessages(prev=>({...prev,[cid]:[...(prev[cid]??[]),{id:crypto.randomUUID(),author:'Joy',text,time:new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}]})),reactToMessage:(cid,id)=>setMessages(prev=>({...prev,[cid]:(prev[cid]??[]).map(m=>m.id===id?{...m,reactions:(m.reactions??0)+(m.reacted?-1:1),reacted:!m.reacted}:m)})),memories,addMemory:memory=>setMemories(prev=>[memory,...prev]),updateMemory:(id,changes)=>setMemories(prev=>prev.map(m=>m.id===id?{...m,...changes}:m)),...savingsState,notificationRead,markRead:()=>setNotificationRead(true)};
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useWins(){const store=useContext(Context);if(!store)throw new Error('Little Wins provider is missing');return store;}
