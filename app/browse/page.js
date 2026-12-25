import Catalog from '../../components/Catalog';

export default async function BrowsePage({ searchParams }) {
  const { category } = await searchParams;
  return <Catalog category={typeof category === 'string' && category || 'all'} />;
}
