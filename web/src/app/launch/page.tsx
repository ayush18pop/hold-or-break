'use client';
import dynamic from 'next/dynamic';

// One launch: the game runs on the clock and the chain, so it renders in the browser only.
const App = dynamic(() => import('@/components/App'), { ssr: false });
export default function Page() { return <App />; }
