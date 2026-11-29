'use client';
import dynamic from 'next/dynamic';

// The home page: every live launch as a card (design pick A, 29 Nov). The local time-warp demo goes straight to /launch.
const Home = dynamic(() => import('@/components/Home'), { ssr: false });
export default function Page() { return <Home />; }
