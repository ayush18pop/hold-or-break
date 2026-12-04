'use client';
import dynamic from 'next/dynamic';

// The same market view as a live launch, driven by a recorded week. Nothing on this route is sent to the chain.
const App = dynamic(() => import('@/components/App'), { ssr: false });
export default function Page() { return <App />; }
