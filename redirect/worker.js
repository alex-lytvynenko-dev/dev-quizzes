// Permanent redirects from the old addresses to the same page on keeplearning.dev.
const folders = {
  'yaml.lakeguard.dev': '/yaml',
  'k8s.lakeguard.dev': '/k8s',
  'hcl.lakeguard.dev': '/hcl',
  'actions.lakeguard.dev': '/actions',
  'learn.lakeguard.dev': '',
  'www.keeplearning.dev': '',
};

// Stages that were on the YAML site before there was a Kubernetes site.
const movedToK8s = /^(\/de)?\/(manifests|config|helm|eks|production)(\/|$)/;

export function target(address) {
  const { hostname, pathname, search } = new URL(address);
  const folder = hostname === 'yaml.lakeguard.dev' && movedToK8s.test(pathname) ? '/k8s' : folders[hostname] ?? '';
  return `https://keeplearning.dev${folder}${pathname}${search}`;
}

export default { fetch: (request) => Response.redirect(target(request.url), 301) };
