import { redirect } from 'next/navigation';

export default function Home() {
  // For now, redirect to dashboard
  // In Phase 2, this will check auth status
  redirect('/dashboard');
}
