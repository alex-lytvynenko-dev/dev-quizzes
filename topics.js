// The topics, in the order shown, with their quizzes. Each has a card on the start page, a page of its
// own at /<id>/ and a heading in the "Quizzes" menu.
// To add a quiz, add it to its topic here (and name it in the topic's description) and put its picture
// in learn/thumbnails/ (and in each translations/<code>/learn/thumbnails/). A picture is 1800×860: the
// colored top of the quiz's main page without its header, with the whole button, centred on that color.
// A topic shows once it has a quiz.
export const topics = [
  {
    id: 'every-developer',
    color: '#ffd12e',
    title: 'Licence to Google',
    name: 'Basics you\'re too senior to ask about',
    search: 'Every developer should know', // plain words for the page's title in search results
    description: 'What every developer should know: quizzes on YAML, JSON, Linux, Git and SQL. Free, no account.',
    about: 'Five quizzes on the tools that turn up in almost every job in software: YAML and JSON for configuration and APIs, Linux and Bash for the command line, Git for version control and SQL for databases. Each one starts with the basics and ends with a final test.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'yaml', menu: 'YAML', title: 'YAML quiz',
        text: 'Keys, lists, anchors, tags and the traps that wait in production files.',
        alt: 'Main page of the YAML quiz',
      },
      {
        id: 'json', menu: 'JSON', title: 'JSON quiz',
        text: 'Syntax and traps, APIs, jq, JSON Schema and patches.',
        alt: 'Main page of the JSON quiz',
      },
      {
        // card: the name on the topic's card, where it differs from the menu's
        id: 'linux', menu: 'Linux', card: 'Bash', title: 'Linux and Bash quiz',
        text: 'From the first command to Bash scripts that you can trust.',
        alt: 'Main page of the Linux and Bash quiz',
      },
      {
        id: 'git', menu: 'Git', title: 'Git quiz',
        text: 'Commits, branches, pull requests and how to undo your mistakes.',
        alt: 'Main page of the Git quiz',
      },
      {
        id: 'sql', menu: 'SQL', title: 'SQL quiz',
        text: 'From the first SELECT to joins, window functions, indexes and transactions.',
        alt: 'Main page of the SQL quiz',
      },
    ],
  },
  {
    id: 'containers',
    color: '#74c7ff',
    title: 'Live and Let Pods Die',
    name: 'Containers and Kubernetes',
    description: 'Quizzes and hands-on tasks for Docker, Compose, Kubernetes and Helm. Free, in your browser, no account.',
    about: 'Containers pack an application with everything it needs, so it runs the same on your laptop, on a test server and in production. Start with Docker: images, containers, Dockerfiles and Compose. Then move on to Kubernetes, which runs containers across many machines: manifests, Helm templates and what changes in production. Finish with Helm, which packages all those manifests and remembers what you did to them.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'docker', menu: 'Docker', title: 'Docker and Compose quiz',
        text: 'From the first container to Compose and images that are ready for production.',
        alt: 'Main page of the Docker and Compose quiz',
      },
      {
        id: 'k8s', menu: 'Kubernetes', title: 'Kubernetes quiz',
        text: 'Manifests, Helm charts and production, with an optional stage about EKS.',
        alt: 'Main page of the Kubernetes quiz',
      },
      {
        id: 'helm', menu: 'Helm', title: 'Helm quiz',
        text: 'Charts, values and releases, and how to get one unstuck.',
        alt: 'Main page of the Helm quiz',
      },
    ],
  },
  {
    id: 'automation',
    color: '#7fe0a7',
    title: 'No Time to Click',
    name: 'Automation and cloud',
    description: 'Quizzes and hands-on tasks for Terraform and GitHub Actions. Free, in your browser, no account.',
    about: 'Practice the two tools that often build and ship an application: Terraform for infrastructure as code, and GitHub Actions for CI/CD workflows. Both go from the first file to safe changes in a team.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'hcl', menu: 'Terraform', title: 'Terraform and HCL quiz',
        text: 'From the first resource to state, modules and safe changes in a team.',
        alt: 'Main page of the Terraform and HCL quiz',
      },
      {
        id: 'actions', menu: 'Actions', title: 'GitHub Actions quiz',
        text: 'Workflows, caching, reuse and safe deploys.',
        alt: 'Main page of the GitHub Actions quiz',
      },
    ],
  },
  {
    id: 'networking',
    color: '#ff9166',
    title: 'The Name\'s Server. Name Server.',
    name: 'You blame the network. The network blames you.',
    search: 'Networking',
    description: 'Quizzes and hands-on tasks for IP addresses, DNS, HTTP and APIs. Free, in your browser, no account.',
    about: 'When something cannot connect, the cause is often an address, a name or a request. These quizzes cover IP addresses and subnetting, DNS records and resolution, and HTTP methods, status codes and REST APIs.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'ip', menu: 'IP', title: 'IP addresses and subnets quiz',
        text: 'From binary and subnet masks to routing, NAT and IPv6.',
        alt: 'Main page of the IP addresses and subnets quiz',
      },
      {
        id: 'dns', menu: 'DNS', title: 'DNS quiz',
        text: 'Records, resolvers and caches, zone files, mail protection and DNSSEC.',
        alt: 'Main page of the DNS quiz',
      },
      {
        id: 'http', menu: 'HTTP', title: 'HTTP and APIs quiz',
        text: 'Requests, status codes and REST APIs that are secure, cached and reliable.',
        alt: 'Main page of the HTTP and APIs quiz',
      },
    ],
  },
  {
    id: 'languages',
    color: '#c3a6ff',
    title: 'From Stack Overflow with Love',
    name: 'Copy, paste, pray.',
    search: 'Programming languages',
    description: 'Python, JavaScript and regular expression quizzes with hands-on tasks. Free, in your browser, no account.',
    about: 'AI will write your code in seconds. Explaining to your client why it dropped the database is still your job. Start with Python, from the first variable to asyncio: read a short recap, answer ten questions, then write code and run it in your browser. Nothing to install. Carry on with JavaScript, where everything is possible and typeof null is an object. Then take on regular expressions, the one thing everybody copies and nobody rereads.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'python', menu: 'Python', title: 'Python quiz',
        text: 'From the first variable to classes, type hints and asyncio.',
        alt: 'Main page of the Python quiz',
      },
      {
        id: 'javascript', menu: 'JavaScript', title: 'JavaScript quiz',
        text: 'From types and coercion to closures, classes and the event loop.',
        alt: 'Main page of the JavaScript quiz',
      },
      {
        id: 'regex', menu: 'Regex', title: 'Regular expressions quiz',
        text: 'From the first dot to groups, lookarounds and patterns that never finish.',
        alt: 'Main page of the Regular expressions quiz',
      },
    ],
  },
  {
    id: 'security',
    color: '#ff9ec4',
    title: 'You Only Leak Twice',
    name: 'Once in the repo. Once in the news.',
    search: 'Security',
    description: 'Quizzes and hands-on tasks for web security, secrets, keys and certificates. Free, no account.',
    about: 'Learn how common web attacks work and how to stop them: injection, cross-site scripting and broken permissions. Then look after passwords, tokens, SSH keys and TLS certificates, and see what to do after a leak.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'websec', menu: 'Web security', title: 'Web security basics quiz',
        text: 'Injection, cross-site scripting, sessions and permissions, with code to repair.',
        alt: 'Main page of the Web security basics quiz',
      },
      {
        id: 'secrets', menu: 'Secrets', title: 'Secrets and certificates quiz',
        text: 'Password hashes, tokens, SSH keys, TLS certificates and what to do after a leak.',
        alt: 'Main page of the Secrets and certificates quiz',
      },
    ],
  },
  {
    id: 'ai',
    color: '#c6e76b',
    title: 'Dr. Know',
    name: 'Knows everything. Makes up the rest.',
    search: 'AI',
    description: 'Quizzes and hands-on tasks on how AI models and agents work. Free, in your browser, no account.',
    about: 'Find out how AI models work, what tokens and context are and how to check an answer. Then see how agents use tools, remember things and stay within their permissions.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'ai-basics', menu: 'AI basics', card: 'Basics', title: 'AI basics quiz',
        text: 'Terms, tokens, prompts, checking answers, privacy and costs.',
        alt: 'Main page of the AI basics quiz',
      },
      {
        id: 'ai-agents', menu: 'AI agents', card: 'Agents', title: 'AI agents quiz',
        text: 'Tool calls, MCP, memory, retrieval, testing and what an agent may never do alone.',
        alt: 'Main page of the AI agents quiz',
      },
    ],
  },
  {
    id: 'backend',
    color: '#c5ced8',
    title: 'For Your APIs Only',
    name: '500 reasons it\'s not the frontend\'s fault',
    search: 'Backend development',
    description: 'Node.js, REST API design and GraphQL quizzes with hands-on tasks for backend work. Free, in your browser, no account.',
    about: 'The button works. The request arrives. Everything after that is your problem. Start with Node.js: modules and npm, files and streams, the event loop, and servers that shut down politely. It has one thread and a thousand dependencies, and you will meet both. Then design REST APIs that other people can live with: resources, status codes, errors and retries. Then take on GraphQL, where clients ask for exactly what they want and you find out what that costs.', // small text at the bottom of the topic's page
    quizzes: [
      {
        id: 'nodejs', menu: 'Node.js', title: 'Node.js quiz',
        text: 'Modules, npm, streams, the event loop and servers that shut down politely.',
        alt: 'Main page of the Node.js quiz',
      },
      {
        id: 'rest', menu: 'REST APIs', title: 'REST APIs quiz',
        text: 'Resources, status codes, pagination, errors, versions and safe retries.',
        alt: 'Main page of the REST APIs quiz',
      },
      {
        id: 'graphql', menu: 'GraphQL', title: 'GraphQL quiz',
        text: 'Queries, schemas, resolvers, errors and limits for expensive queries.',
        alt: 'Main page of the GraphQL quiz',
      },
    ],
  },
];

// The joker: the last card, for the advanced topics, outside the list and the suits' order. Its card
// names no quiz. Its page shows a casino chip for each subtopic (`sections`), and a subtopic's own
// page at /advanced/<id>/ has the quizzes' cards. To add a subtopic, add it to `sections`.
const aws = [
  {
    id: 'eks', menu: 'EKS', title: 'Advanced EKS quiz',
    text: 'Access, pod networking, nodes, storage, upgrades and the ways they break.',
    alt: 'Main page of the advanced EKS quiz',
  },
];
const architecture = [
  {
    id: 'architecture', menu: 'Software architecture', title: 'Advanced software architecture quiz',
    text: 'Monoliths and microservices, domain boundaries, events, sagas and technical debt.',
    alt: 'Main page of the advanced software architecture quiz',
  },
];
const hacking = [
  {
    id: 'recon', menu: 'Reconnaissance', title: 'Reconnaissance quiz',
    text: 'OSINT, DNS, certificate logs, port scanning, attack surface and what gives a scan away.',
    alt: 'Main page of the reconnaissance quiz',
  },
  {
    id: 'malware', menu: 'Malware and ransomware', title: 'Advanced malware and ransomware quiz',
    text: 'Families, static and dynamic analysis, indicators, response and recovery.',
    alt: 'Main page of the advanced malware and ransomware quiz',
  },
  {
    id: 'identity', menu: 'Identity attacks', title: 'Identity attacks quiz',
    text: 'Active Directory, Kerberos, relay, certificates, Entra ID, tokens and MFA.',
    alt: 'Main page of the identity attacks quiz',
  },
  {
    id: 'detection', menu: 'Detection', title: 'Detection and forensics quiz',
    text: 'Logs, Sigma rules, hunting, incident response and evidence from memory, disk and cloud.',
    alt: 'Main page of the detection and forensics quiz',
  },
  {
    id: 'privesc', menu: 'Privilege escalation', title: 'Privilege escalation quiz',
    text: 'Sudo, SUID, Windows services, persistence, lateral movement and what gives them away.',
    alt: 'Main page of the privilege escalation quiz',
  },
  {
    id: 'ai-attacks', menu: 'Attacks on AI', title: 'Attacks on AI quiz',
    text: 'Prompt injection, agents and tools, jailbreaks, poisoning, data leaks and the model supply chain.',
    alt: 'Main page of the attacks on AI quiz',
  },
  {
    id: 'crypto', menu: 'Cryptography attacks', title: 'Cryptography attacks quiz',
    text: 'Padding oracles, nonce reuse, length extension, downgrades, side channels and post-quantum cryptography.',
    alt: 'Main page of the cryptography attacks quiz',
  },
  {
    id: 'supply-chain', menu: 'Supply chain', title: 'Supply chain attacks quiz',
    text: 'Poisoned packages, hijacked pipelines, worms and what gives them away.',
    alt: 'Main page of the supply chain attacks quiz',
  },
  {
    id: 'social', menu: 'Social engineering', title: 'Social engineering quiz',
    text: 'Pretexts, phishing, MFA bypass, deepfakes, payment fraud, doors and real attack chains.',
    alt: 'Main page of the social engineering quiz',
  },
  {
    id: 'network', menu: 'Network attacks', title: 'Network attacks quiz',
    text: 'ARP, DHCP, BGP hijacks, DNS, TLS interception, Wi-Fi, VPNs, edge devices and denial of service.',
    alt: 'Main page of the network attacks quiz',
  },
  {
    id: 'cloud-attacks', menu: 'Cloud attacks', title: 'Cloud attacks quiz',
    text: 'IAM escalation, metadata theft, storage, container escape and Kubernetes.',
    alt: 'Main page of the cloud attacks quiz',
  },
  {
    id: 'binexp', menu: 'Binary exploitation', title: 'Binary exploitation quiz',
    text: 'Memory corruption, mitigations, fuzzing and reverse engineering.',
    alt: 'Main page of the binary exploitation quiz',
  },
  {
    id: 'hacking-history', menu: 'History of Hacking', title: 'History of Hacking quiz',
    text: 'Phreaks, worms, great breaches, ransomware and state operations.',
    alt: 'Main page of the History of Hacking quiz',
  },
  {
    id: 'web-exploitation', menu: 'Web exploitation', title: 'Web exploitation quiz',
    text: 'SSRF, request smuggling, cache attacks, deserialization, races, OAuth, JWT and API flaws.',
    alt: 'Main page of the web exploitation quiz',
  },
];
const sections = [
  {
    id: 'aws',
    name: 'AWS', // on the chip; names of products are not translated
    long: 'Amazon Web Services',
    search: 'Advanced AWS topics',
    description: 'Advanced quizzes on Amazon Web Services, starting with Amazon EKS. Free, in your browser, no account.',
    quizzes: aws,
  },
  {
    id: 'architecture',
    name: 'Architecture',
    color: '#1c6b45', // of its chip
    long: 'Boundaries, events and debt',
    search: 'Advanced software architecture',
    description: 'Advanced quizzes on software architecture: monoliths and microservices, domains, events and debt. Free, in your browser, no account.',
    quizzes: architecture,
  },
  {
    id: 'hacking',
    name: 'Hacking',
    deck: true, // a chip that opens, and a deck of cards for its quizzes (hacking.js)
    long: 'Root always wins',
    search: 'Hacking quizzes',
    description: 'Hacking quizzes with hands-on tasks, one subject per card: how attacks work and what gives them away. Free, no account.',
    quizzes: hacking,
  },
];
export const joker = {
  id: 'advanced',
  color: '#a3142a',
  title: 'The Docs Are Not Enough',
  name: 'Licence to guess.',
  search: 'Advanced topics',
  description: 'Advanced topics for after the basics: long quizzes on EKS, software architecture and hacking. Free, in your browser, no account.',
  about: 'We\'ve been expecting you. Just not this early.',
  sections,
  quizzes: sections.flatMap((s) => s.quizzes),
};

export const shownTopics = [...topics, joker].filter((t) => t.quizzes.length > 0);
