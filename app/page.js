import Catalog from '../components/Catalog';

// Personalized shelves and listening history are loaded by the client.
export const revalidate = 300;

export default function HomePage() {
  return <Catalog />;
}
