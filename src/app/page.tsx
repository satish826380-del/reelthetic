import { ClientPage } from './ClientPage';

export default function HomePage() {
  return <ClientPage route="home" dashboard={process.env.NEW_DASHBOARD === 'true'} />;
}
