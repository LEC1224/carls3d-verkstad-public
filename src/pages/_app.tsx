import Head from "next/head";
import type { AppProps } from "next/app";
import "../styles/globals.css";
import { SiteProvider } from "../components/SiteProvider";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <SiteProvider site={pageProps.site}><Component {...pageProps} /></SiteProvider>
    </>
  );
}
