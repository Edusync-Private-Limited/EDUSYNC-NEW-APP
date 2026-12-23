import React from 'react';

export function RouteMapFrame({ html }: { html: string }) {
  return <iframe title="School bus route map" sandbox="allow-scripts" srcDoc={html}
    style={{ width: '100%', height: 360, border: 0 }} />;
}
