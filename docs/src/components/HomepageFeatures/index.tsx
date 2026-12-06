import type {ReactNode} from 'react';
import clsx from 'clsx';
import Heading from '@theme/Heading';
import styles from './styles.module.css';

type FeatureItem = {
  title: string;
  Svg: React.ComponentType<React.ComponentProps<'svg'>>;
  description: ReactNode;
};

const FeatureList: FeatureItem[] = [
  {
    title: 'AI that knows your business',
    Svg: require('@site/static/img/feature-sdks.svg').default,
    description: (
      <>
        Teach the assistant from your website, files and FAQs, and let it look things up in your own
        systems, safely.
      </>
    ),
  },
  {
    title: 'Every channel, one inbox',
    Svg: require('@site/static/img/feature-messaging.svg').default,
    description: (
      <>
        Your website chat, WhatsApp, email, Telegram, Facebook and Instagram, worked by your team in one
        shared inbox.
      </>
    ),
  },
  {
    title: 'Built to build on',
    Svg: require('@site/static/img/feature-ai.svg').default,
    description: (
      <>
        SDKs for JavaScript, React, Angular, Python, .NET, Flutter and Swift, a REST API, webhooks and an
        MCP server.
      </>
    ),
  },
];

function Feature({title, Svg, description}: FeatureItem) {
  return (
    <div className={clsx('col col--4')}>
      <div className="text--center">
        <Svg className={styles.featureSvg} role="img" />
      </div>
      <div className="text--center padding-horiz--md">
        <Heading as="h3">{title}</Heading>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): ReactNode {
  return (
    <section className={styles.features}>
      <div className="container">
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  );
}
