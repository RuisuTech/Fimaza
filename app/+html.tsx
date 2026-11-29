import { ScrollViewStyleReset } from 'expo-router/html';
import { type PropsWithChildren } from 'react';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="es">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no"
        />
        <title>Fimaza Multiplataforma</title>
        <meta
          name="description"
          content="Sistema de gestión de inventario, ventas y compras."
        />
        <meta name="theme-color" content="#0B2545" />
        <link rel="icon" href="/favicon.ico" />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              input:focus,
              textarea:focus {
                outline: 2px solid #255bb3;
                outline-offset: -1px;
              }
              a,
              [role="button"],
              [role="link"] {
                -webkit-tap-highlight-color: transparent;
              }
            `,
          }}
        />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
