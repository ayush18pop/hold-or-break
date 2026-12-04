'use client';
import dynamic from 'next/dynamic';

const NewCoin = dynamic(() => import('@/components/NewCoin'), { ssr: false });
export default function Page() { return <NewCoin />; }
