import { redirect } from 'next/navigation';
export default function Root() { redirect(`/c/${process.env.DEFAULT_CONFERENCE_SLUG ?? 'artha-2027'}`); }
