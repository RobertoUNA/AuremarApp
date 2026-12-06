import { getServerSession } from '@/core/auth/session';
import { buildTemplateCsv } from '@/modules/ingestion/parsers/template-generator';

export const dynamic = 'force-dynamic';

const TEMPLATE_FILENAME = 'plantilla-importacion-compras.csv';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return new Response('No autorizado.', { status: 401 });
  }

  const csv = buildTemplateCsv({ includeExamples: true });

  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${TEMPLATE_FILENAME}"`,
      'Cache-Control': 'no-store',
    },
  });
}
