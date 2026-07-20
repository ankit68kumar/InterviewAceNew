import fs from 'fs';
import path from 'path';

interface Intent {
  idPrefix: string;
  question: string;
  phrasings: string[];
  keywords: string[];
  answerTemplate: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
}

const categoriesData: Record<string, Intent[]> = {
  hr: [
    {
      idPrefix: 'hr-whyjoin',
      question: 'Why do you want to join our company?',
      phrasings: [
        'Why do you want to work here?',
        'What makes you interested in our company?',
        'Why are you applying for this position at our firm?'
      ],
      keywords: ['why', 'join', 'company', 'firm', 'work', 'interest'],
      answerTemplate: 'I am drawn to your company because of your focus on scalable engineering and your culture of high-quality software craftsmanship. Having worked with {{skills}} for {{experience_years}} years, I want to apply my expertise to solve your complex technical challenges and align with your product vision.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'hr-salary',
      question: 'What are your salary expectations?',
      phrasings: [
        'What is your target salary?',
        'How much do you expect to make?',
        'Can you share your compensation expectations?'
      ],
      keywords: ['salary', 'expectation', 'compensation', 'expect', 'make', 'pay'],
      answerTemplate: 'I am open to a competitive compensation package that aligns with the market rate for a Senior Engineer with my expertise and {{experience_years}} years of experience. I am happy to discuss numbers once we find that there is a mutual technical and cultural fit.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'hr-aboutself',
      question: 'Tell me about yourself / walk me through your resume.',
      phrasings: [
        'Walk me through your background.',
        'Describe your professional journey.',
        'Tell me about your career experience.'
      ],
      keywords: ['tell', 'about', 'yourself', 'walk', 'resume', 'background', 'journey'],
      answerTemplate: 'I am {{name}}, a software engineer with {{experience_years}} years of professional experience specializing in {{skills}}. Throughout my career, I have focused on building high-performance applications, mentoring engineers, and implementing resilient cloud architectures, most notably on {{project_name}}.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'hr-strengths',
      question: 'What are your greatest strengths?',
      phrasings: [
        'What do you consider your greatest strength?',
        'What are you best at professionally?',
        'What is your key superpower as an engineer?'
      ],
      keywords: ['greatest', 'strength', 'strengths', 'best', 'superpower'],
      answerTemplate: 'My greatest strengths are my strong analytical problem-solving skills, my deep expertise in {{skills}}, and my ability to collaborate cross-functionally. I excel at translating abstract product requirements into highly scalable and maintainable engineering architectures.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'hr-weakness',
      question: 'What is your greatest weakness?',
      phrasings: [
        'What do you consider your biggest weakness?',
        'What is an area of growth for you?',
        'What is something you struggle with?'
      ],
      keywords: ['greatest', 'weakness', 'biggest', 'struggle', 'growth'],
      answerTemplate: 'My greatest weakness has been my tendency to dive too deeply into micro-optimizations early in a project. Over time, I have learned to focus first on delivering a robust, modular, and functional MVP, and then using profiling tools to optimize bottleneck paths iteratively.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'hr-fiveyears',
      question: 'Where do you see yourself in 5 years?',
      phrasings: [
        'Where do you want to be in five years?',
        'What are your long-term career goals?',
        'What is your career plan for the next five years?'
      ],
      keywords: ['see', 'yourself', 'five', 'years', 'goals', 'long-term', 'career'],
      answerTemplate: 'In five years, I see myself leading major system architectures and continuing to mentor engineering teams. I aim to deepen my expertise in highly distributed cloud systems and drive strategic technical decisions that directly impact business growth.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'hr-whyhire',
      question: 'Why should we hire you?',
      phrasings: [
        'What makes you the best candidate for this role?',
        'Why do you stand out among other applicants?',
        'Why are you a good fit for this position?'
      ],
      keywords: ['why', 'hire', 'candidate', 'best', 'fit', 'stand', 'out'],
      answerTemplate: 'You should hire me because I bring a proven track record of designing reliable architectures, {{experience_years}} years of hands-on experience with {{skills}}, and a passion for high-quality software engineering. I am ready to join and make an immediate impact on your delivery speed and system stability.',
      difficulty: 'Intermediate'
    }
  ],
  behavioral: [
    {
      idPrefix: 'beh-conflict',
      question: 'Tell me about a time you had a conflict with a teammate.',
      phrasings: [
        'How do you handle disagreements with colleagues?',
        'Describe a professional conflict you resolved.',
        'Tell me about a disagreement you had over a technical choice.'
      ],
      keywords: ['conflict', 'teammate', 'disagreement', 'resolved', 'colleague', 'handle'],
      answerTemplate: 'During a critical phase of {{project_name}}, a teammate and I disagreed on the database choice. Instead of debating, I set up a blameless, data-driven benchmarking test comparing read/write speeds for both options. This collaborative, objective analysis helped us reach a consensus that optimized performance and saved weeks of rework.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'beh-failure',
      question: 'Describe a time you failed and what you learned.',
      phrasings: [
        'Tell me about a mistake you made at work.',
        'Describe a project that did not go as planned.',
        'Tell me about a time you faced a major setback.'
      ],
      keywords: ['failed', 'failure', 'mistake', 'learned', 'setback', 'planned'],
      answerTemplate: 'Early in my career, I deployed an un-optimized database query that caused a severe traffic bottleneck. This taught me the critical importance of realistic staging load testing and comprehensive monitoring. Since then, I always profile queries and verify metrics before pushing to production.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'beh-deadline',
      question: 'Tell me about a time you had to work under tight deadlines.',
      phrasings: [
        'How do you manage stress and tight delivery timelines?',
        'Describe a high-pressure project you delivered on time.',
        'Tell me about a time you had to fast-track a deliverable.'
      ],
      keywords: ['tight', 'deadline', 'deadlines', 'stress', 'pressure', 'fast-track'],
      answerTemplate: 'We faced an aggressive deadline to launch a critical compliance feature for {{project_name}}. I organized daily standups, prioritized core functionality over non-essential enhancements, and worked closely with QA to run concurrent testing loops, successfully deploying a stable release on time.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'beh-proudproject',
      question: 'Describe a project you are particularly proud of.',
      phrasings: [
        'What is your most successful professional achievement?',
        'Tell me about a project you led that had a huge impact.',
        'What engineering project are you most proud of?'
      ],
      keywords: ['proud', 'project', 'achievement', 'success', 'impact', 'led'],
      answerTemplate: 'I am incredibly proud of leading the architecture for {{project_name}}. Utilizing {{skills}}, I designed a high-throughput, fault-tolerant system that significantly improved user response times. We achieved a major reduction in infrastructure costs while boosting platform reliability to 99.99% uptime.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'beh-initiative',
      question: 'Tell me about a time you took initiative on a task.',
      phrasings: [
        'Describe a time you solved a problem without being asked.',
        'Tell me about a time you went outside your core responsibilities.',
        'When did you take the lead on an engineering improvement?'
      ],
      keywords: ['initiative', 'without', 'asked', 'outside', 'lead', 'lead', 'took'],
      answerTemplate: 'I noticed our developer onboarding process was taking over two weeks due to manual system configurations. I took the initiative to script the entire local development environment setup using Docker and shell scripts, reducing the developer onboarding and setup time from weeks to under two hours.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'beh-feedback',
      question: 'How do you handle feedback or criticism?',
      phrasings: [
        'Tell me about a time you received tough feedback.',
        'How do you respond to negative design reviews?',
        'Describe your approach to receiving professional critique.'
      ],
      keywords: ['handle', 'feedback', 'criticism', 'critique', 'tough', 'respond'],
      answerTemplate: 'I view professional feedback as a valuable tool for growth. During an architecture review, a senior colleague pointed out that my design had potential horizontal scaling limits. I listened with an open mind, analyzed their suggestions, and refactored the caching layers to achieve a highly scalable system.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'beh-aboveandbeyond',
      question: 'Tell me about a time you went above and beyond.',
      phrasings: [
        'Describe a time you exceeded expectations.',
        'Tell me about going extra miles to deliver a project.',
        'When did you do more than what was required of you?'
      ],
      keywords: ['above', 'beyond', 'exceeded', 'expectations', 'extra', 'miles'],
      answerTemplate: 'During a major system release, we encountered an unexpected memory leak in production. Although I was off-duty, I hopped online to assist the on-call team, built a memory heap dump profiling environment, isolated the offending closure, and safely deployed a hotfix within three hours.',
      difficulty: 'Advanced'
    }
  ],
  communication: [
    {
      idPrefix: 'com-explaintech',
      question: 'How do you explain complex technical concepts to non-technical stakeholders?',
      phrasings: [
        'Can you describe your communication style with product managers?',
        'How do you simplify deep engineering details?',
        'Tell me about translating technical concepts for business users.'
      ],
      keywords: ['explain', 'complex', 'non-technical', 'stakeholders', 'simplify', 'translate'],
      answerTemplate: 'I rely heavily on analogies and focus on business value rather than raw implementation details. Instead of discussing database index structures, I explain them in terms of page tables of a book, framing the conversation around performance improvements, user experience, and cost savings.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'com-persuade',
      question: 'Describe a time you had to persuade someone to adopt your technical approach.',
      phrasings: [
        'How do you advocate for your architectural designs?',
        'Tell me about convincing team members to use a new tool.',
        'How do you handle engineering pushback on your plans?'
      ],
      keywords: ['persuade', 'advocate', 'convince', 'pushback', 'approach', 'designs'],
      answerTemplate: 'To convince the team to migrate to a new microservices framework, I built a small, fully functional proof-of-concept. I presented clear metrics showing a 40% reduction in CPU overhead and a simplified CI/CD pipeline, turning abstract technical debates into concrete, undeniable data.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'com-remoteteam',
      question: 'How do you handle alignment and updates in a distributed remote team?',
      phrasings: [
        'Describe your approach to remote asynchronous communication.',
        'How do you maintain collaboration across multiple time zones?',
        'How do you stay aligned with distributed engineers?'
      ],
      keywords: ['remote', 'distributed', 'alignment', 'collaboration', 'asynchronous', 'timezone'],
      answerTemplate: 'I advocate for a documentation-first, asynchronous culture. I write detailed design docs, maintain transparent project boards, use structured Slack updates, and record quick Loom screen walks. This ensures that every developer has immediate access to critical context, regardless of their timezone.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'com-documentation',
      question: 'What is your approach to documentation and knowledge sharing?',
      phrasings: [
        'Why is technical documentation important to you?',
        'How do you share knowledge within your engineering team?',
        'Describe your strategy for writing system runbooks.'
      ],
      keywords: ['documentation', 'knowledge', 'sharing', 'runbooks', 'write', 'wiki'],
      answerTemplate: 'I treat documentation as a core engineering deliverable. I maintain clear READMEs, architectural decision records (ADRs), API schemas, and production disaster recovery runbooks. This prevents tribal knowledge and empowers developers to debug and contribute self-sufficiently.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'com-misunderstanding',
      question: 'Tell me about a time you had a misunderstanding with a client or manager.',
      phrasings: [
        'How do you handle alignment gaps with leadership?',
        'Describe a communication breakdown you resolved.',
        'Tell me about resolving a mismatch in project expectations.'
      ],
      keywords: ['misunderstanding', 'breakdown', 'mismatch', 'resolved', 'expectations', 'alignment'],
      answerTemplate: 'We once had a mismatch regarding project scope boundaries. To resolve it, I immediately organized a call, walked through the user stories step-by-step, captured decisions in writing, and created a shared visual wireframe. This structured alignment process became our template for future planning.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'com-projectlate',
      question: 'How do you communicate progress when a project is running late?',
      phrasings: [
        'What do you do if you are going to miss a deadline?',
        'How do you handle conveying bad news about launch delays?',
        'How do you manage stakeholder expectations for delayed features?'
      ],
      keywords: ['late', 'miss', 'deadline', 'delays', 'conveying', 'progress', 'expectations'],
      answerTemplate: 'I communicate delays proactively and transparently, never at the last minute. I present a clear analysis of why the bottleneck occurred, outline the precise steps we are taking to resolve it, and offer a modified timeline or a phased release plan focusing on core functionality.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'com-culture',
      question: 'How do you foster an open and collaborative communication culture?',
      phrasings: [
        'How do you encourage junior developers to ask questions?',
        'Describe your approach to creating a psychologically safe team.',
        'How do you build a collaborative atmosphere on your engineering projects?'
      ],
      keywords: ['foster', 'culture', 'collaborative', 'encourage', 'safe', 'psychological'],
      answerTemplate: 'I lead by example—being transparent about my mistakes, writing objective code reviews, and creating dedicated spaces for questions. I run collaborative post-mortems focusing on system improvements rather than individual blame, establishing true psychological safety.',
      difficulty: 'Advanced'
    }
  ],
  leadership: [
    {
      idPrefix: 'lead-mentorship',
      question: 'Tell me about a time you mentored a junior engineer.',
      phrasings: [
        'How do you help junior developers grow?',
        'Describe your experience coaching other engineers.',
        'Tell me about mentoring someone to a senior level.'
      ],
      keywords: ['mentored', 'junior', 'grow', 'coaching', 'engineers', 'mentorship'],
      answerTemplate: 'I mentored a junior engineer by setting up structured, bi-weekly 1-on-1s, engaging in pair programming sessions, and delegating modular components of {{project_name}} to build their confidence. Within a year, they successfully took ownership of our entire database layer.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'lead-performance',
      question: 'How do you handle performance issues in a team?',
      phrasings: [
        'What is your approach to dealing with an underperforming developer?',
        'Describe a time you managed a struggling team member.',
        'How do you help an engineer improve their performance?'
      ],
      keywords: ['performance', 'underperforming', 'struggling', 'improve', 'issues', 'developer'],
      answerTemplate: 'I handle underperformance with empathy and actionable steps. I first schedule a private 1-on-1 to understand if there are external blockers. I then collaborate to design a clear, structured recovery plan with weekly milestones, providing close support and transparent feedback.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'lead-style',
      question: 'Describe your engineering leadership or management style.',
      phrasings: [
        'What is your philosophy of technical leadership?',
        'How do you lead software engineering teams?',
        'Describe your style as a tech lead.'
      ],
      keywords: ['leadership', 'style', 'management', 'philosophy', 'tech', 'lead'],
      answerTemplate: 'My leadership style is centered around servant leadership and extreme technical transparency. I focus on removing operational blockers, setting high standards through clean architectural design, and empowering developers to take full ownership of their systems and features.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'lead-delegation',
      question: 'How do you delegate tasks and projects to team members?',
      phrasings: [
        'What is your approach to assigning engineering tasks?',
        'How do you balance workload in a development sprint?',
        'How do you decide who works on what?'
      ],
      keywords: ['delegate', 'assigning', 'tasks', 'workload', 'sprint', 'assign'],
      answerTemplate: 'I delegate by matching team members\' strengths and career goals with project requirements. During sprint planning, I break down large epics into clear, self-contained tasks, ensuring that everyone has ownership over meaningful work and receives opportunities to grow.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'lead-migration',
      question: 'Tell me about a time you led a major technical migration.',
      phrasings: [
        'Describe your experience managing a system upgrade.',
        'How do you plan and execute complex architectural migrations?',
        'Tell me about leading a database or framework replacement.'
      ],
      keywords: ['led', 'migration', 'upgrade', 'execute', 'architectural', 'replacement'],
      answerTemplate: 'I led a complex zero-downtime database migration for {{project_name}}. I drafted a phased rollout plan, implemented dual-writing patterns to sync legacy and target databases, verified data integrity via script, and safely routed traffic, ensuring uninterrupted service.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'lead-disagreement',
      question: 'How do you resolve a technical disagreement between senior engineers?',
      phrasings: [
        'How do you mediate engineering design conflicts?',
        'What do you do when senior developers hit a deadlock on an architecture?',
        'How do you resolve architectural disputes in your team?'
      ],
      keywords: ['disagreement', 'resolve', 'mediate', 'deadlock', 'disputes', 'senior'],
      answerTemplate: 'I resolve disagreements by steering the discussion back to empirical metrics and business goals. I ask both sides to outline pros, cons, and performance impacts in writing. If a deadlock persists, we run a short, time-boxed proof of concept to decide with real data.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'lead-advocate',
      question: 'How do you advocate for your team\'s needs and budget to senior leadership?',
      phrasings: [
        'How do you justify paying off technical debt to business stakeholders?',
        'How do you secure budget or resources for engineering tools?',
        'Describe your strategy for presenting team needs to executives.'
      ],
      keywords: ['advocate', 'needs', 'budget', 'justify', 'debt', 'stakeholders', 'executives'],
      answerTemplate: 'I translate engineering needs into clear business outcomes. When advocating for paying off technical debt, I don\'t talk about refactoring code—instead, I present data showing how fixing the debt will reduce customer incident tickets by 50% and boost feature delivery velocity.',
      difficulty: 'Advanced'
    }
  ],
  devops: [
    {
      idPrefix: 'dev-philosophy',
      question: 'What is the core philosophy of DevOps?',
      phrasings: [
        'Can you explain the main goal of DevOps?',
        'What does DevOps mean to you as an engineer?',
        'How does DevOps bridge the gap between development and operations?'
      ],
      keywords: ['philosophy', 'devops', 'goal', 'bridge', 'gap', 'collaboration'],
      answerTemplate: 'DevOps is a culture and set of practices that unifies development and operations. It emphasizes shared ownership, automation of CI/CD, rapid feedback loops, and continuous monitoring, ensuring high reliability and faster time-to-market for applications like {{project_name}}.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'dev-iac',
      question: 'Explain the concept of Infrastructure as Code (IaC).',
      phrasings: [
        'What is Infrastructure as Code?',
        'Describe the benefits of using IaC tools.',
        'Why should we define our servers as code?'
      ],
      keywords: ['infrastructure', 'code', 'iac', 'benefits', 'tools', 'define'],
      answerTemplate: 'Infrastructure as Code allows you to provision and manage IT resources using declarative machine-readable configuration files. This eliminates configuration drift, enables version-controlled environment history, and ensures rapid, reproducible deployments across staging and production.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'dev-sredevops',
      question: 'What is the difference between DevOps and SRE?',
      phrasings: [
        'How does DevOps compare to Site Reliability Engineering?',
        'What is SRE vs DevOps?',
        'Explain SRE as an implementation of DevOps.'
      ],
      keywords: ['difference', 'devops', 'sre', 'compare', 'engineering', 'reliability'],
      answerTemplate: 'A popular definition is that SRE is a concrete implementation of DevOps. While DevOps focuses on collaboration and breaking down silos, SRE applies software engineering principles to operations—using SLA/SLOs, error budgets, and automation to scale reliably.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'dev-metrics',
      question: 'How do you define and measure deployment velocity?',
      phrasings: [
        'What metrics do you track for release cycles?',
        'Explain DORA metrics and how to use them.',
        'How do you monitor shipping speed and stability?'
      ],
      keywords: ['deployment', 'velocity', 'metrics', 'dora', 'measure', 'shipping'],
      answerTemplate: 'We track the four DORA metrics to balance speed and stability: Deployment Frequency, Lead Time for Changes, Change Failure Rate, and Mean Time to Recovery (MTTR). This ensures our pipelines for {{project_name}} remain both fast and resilient.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'dev-gitops',
      question: 'What is GitOps and how does it work?',
      phrasings: [
        'Explain the core principles of GitOps.',
        'How does GitOps manage cloud applications?',
        'What is the difference between traditional CI/CD and GitOps?'
      ],
      keywords: ['gitops', 'principles', 'manage', 'traditional', 'git', 'declarative'],
      answerTemplate: 'GitOps is an operational framework that uses Git as the single source of truth for declarative infrastructure. Automated controllers (like ArgoCD) continuously reconcile any drift between the desired state stored in Git and the actual running state in the cluster.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'dev-zerodowntime',
      question: 'How do you implement a zero-downtime deployment strategy?',
      phrasings: [
        'What is your approach to rolling upgrades?',
        'Describe how to release features with zero downtime.',
        'Explain rolling updates vs canary deployments.'
      ],
      keywords: ['zero', 'downtime', 'deployment', 'strategy', 'rolling', 'canary', 'upgrades'],
      answerTemplate: 'I implement zero-downtime deployments using strategies like Rolling Updates, Canary Releases, or Blue-Green setups. This involves running health checks on new pods before terminating old ones, and shifting traffic gradually using load balancers or service meshes.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'dev-immutable',
      question: 'What are the benefits of immutable infrastructure?',
      phrasings: [
        'What is immutable infrastructure?',
        'Why should we avoid updating running servers in-place?',
        'Explain the benefits of immutable machine images.'
      ],
      keywords: ['immutable', 'infrastructure', 'benefits', 'in-place', 'servers', 'drift'],
      answerTemplate: 'Immutable infrastructure means that once components are deployed, they are never modified in-place. If changes are needed, we deploy entirely new instances from versioned images. This prevents configuration drift, guarantees consistency across environments, and makes rollbacks trivial.',
      difficulty: 'Intermediate'
    }
  ],
  linux: [
    {
      idPrefix: 'lin-boot',
      question: 'How does the Linux boot process work?',
      phrasings: [
        'Walk me through the stages of booting a Linux system.',
        'What happens when you turn on a Linux machine?',
        'Explain BIOS, GRUB, and Systemd in Linux boot.'
      ],
      keywords: ['boot', 'process', 'linux', 'stages', 'grub', 'bios', 'systemd'],
      answerTemplate: 'The Linux boot process follows: 1. Power-on / BIOS/UEFI POST, 2. GRUB Bootloader initializes from disk, 3. Kernel loads into memory and mounts root filesystem, 4. Systemd (PID 1) starts system services and target runlevels.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'lin-links',
      question: 'Explain the difference between hard links and soft links.',
      phrasings: [
        'What is a symbolic link vs a hard link in Linux?',
        'How do hard links and symlinks differ?',
        'Explain Linux symlinks and hardlinks.'
      ],
      keywords: ['difference', 'hard', 'soft', 'links', 'symlink', 'inode'],
      answerTemplate: 'A hard link is a direct reference to the file\'s physical inode, sharing the same data block; deleting the original file keeps the hard link valid. A soft link (symlink) is a pointer shortcut to the path of the file; if the original is deleted, the symlink breaks.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'lin-monitor',
      question: 'How do you monitor CPU and memory usage in Linux?',
      phrasings: [
        'What command-line utilities do you use to check server metrics?',
        'How do you debug high CPU or low memory in Linux?',
        'Explain top, htop, and vmstat commands.'
      ],
      keywords: ['monitor', 'cpu', 'memory', 'usage', 'linux', 'commands', 'top', 'htop'],
      answerTemplate: 'I use active utilities like `top`, `htop`, or `glances` for interactive analysis. For lower-level metric collection, I use `vmstat` for virtual memory stats, `free -m` for total RAM breakdown, and `iostat` to check disk and I/O bottlenecks.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'lin-inode',
      question: 'What is an inode in Linux filesystems?',
      phrasings: [
        'Explain the role of inodes in Unix.',
        'What happens when a Linux disk runs out of inodes?',
        'What does an inode store?'
      ],
      keywords: ['inode', 'linux', 'filesystems', 'metadata', 'pointers', 'blocks'],
      answerTemplate: 'An inode (index node) is a data structure on Unix-based systems that stores all metadata about a file (permissions, owner, size, timestamps) and block location pointers, except for the actual file name and file contents.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'lin-permissions',
      question: 'How do you manage file permissions and ownership in Linux?',
      phrasings: [
        'Explain chmod and chown commands.',
        'What does chmod 755 or 644 mean?',
        'How do Unix file permission bits work?'
      ],
      keywords: ['permissions', 'ownership', 'linux', 'chmod', 'chown', 'bits', '755'],
      answerTemplate: 'Permissions are divided into Owner, Group, and Others. I use `chmod` to modify read (4), write (2), and execute (1) bits (e.g. 755 is rwxr-xr-x) and `chown` to reassign the file owner and group in our linux operating systems.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'lin-states',
      question: 'Explain the difference between process states (running, sleeping, zombie).',
      phrasings: [
        'What is a zombie process in Linux?',
        'Describe process lifecycle states in Unix.',
        'How does a process go from sleeping to zombie?'
      ],
      keywords: ['process', 'states', 'running', 'sleeping', 'zombie', 'lifecycle'],
      answerTemplate: 'Processes in Linux can be Running (actively on CPU), Sleeping (waiting for an event or I/O), or Zombie (terminated but still in process table because the parent process hasn\'t read its exit status code yet).',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'lin-swap',
      question: 'What is the purpose of the Linux kernel swap space?',
      phrasings: [
        'Why do Linux servers need swap partition?',
        'How does swap space help when RAM is full?',
        'Explain Linux swapping memory behavior.'
      ],
      keywords: ['swap', 'space', 'linux', 'kernel', 'ram', 'swapping', 'memory'],
      answerTemplate: 'Swap space is dedicated disk area used as overflow when physical RAM is exhausted. The Linux kernel swaps inactive memory pages out to disk, keeping the system stable, though disk I/O swapping is significantly slower than RAM.',
      difficulty: 'Intermediate'
    }
  ],
  aws: [
    {
      idPrefix: 'aws-iam',
      question: 'What is the difference between AWS IAM roles and IAM users?',
      phrasings: [
        'How do AWS IAM users and roles differ?',
        'When should you use an IAM role instead of an IAM user?',
        'Explain AWS identity access management roles.'
      ],
      keywords: ['difference', 'aws', 'iam', 'roles', 'users', 'access'],
      answerTemplate: 'An IAM user represents a specific, permanent identity with long-term credentials (password/access keys) for human/system access. An IAM role is a temporary, assumable identity with short-term, rotating credentials used by services or federated logins.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'aws-vpc',
      question: 'Explain the architecture of an AWS VPC.',
      phrasings: [
        'What are the core components of an AWS Virtual Private Cloud?',
        'How do you design a secure AWS VPC architecture?',
        'What is VPC subnetting, route tables, and internet gateways in AWS?'
      ],
      keywords: ['architecture', 'aws', 'vpc', 'subnet', 'internet', 'gateway', 'secure'],
      answerTemplate: 'An AWS VPC is an isolated virtual network containing: 1. Public and Private Subnets across availability zones, 2. Internet Gateway (IGW) for public routing, 3. NAT Gateways for secure outbound private routing, and 4. Route Tables and Security Groups.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'aws-s3',
      question: 'How does AWS S3 ensure high availability and durability?',
      phrasings: [
        'What is AWS S3 durability and redundancy model?',
        'How is Simple Storage Service architected for data persistence?',
        'Explain S3 eleven nines durability.'
      ],
      keywords: ['s3', 'durability', 'availability', 'aws', 'storage', 'nines', 'redundancy'],
      answerTemplate: 'AWS S3 is designed for 99.999999999% (11 nines) of durability by automatically replicating objects across multiple physical devices and independent facilities within an AWS region, securing data from concurrent drive failures.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'aws-loadbalancers',
      question: 'What is the difference between ALB, NLB, and GLB on AWS?',
      phrasings: [
        'How do AWS Application, Network, and Gateway Load Balancers compare?',
        'When should you choose NLB over ALB in AWS?',
        'Explain AWS load balancer types.'
      ],
      keywords: ['load', 'balancers', 'alb', 'nlb', 'glb', 'aws', 'compare', 'application'],
      answerTemplate: 'ALB operates at Layer 7 (HTTP/HTTPS) and routes traffic based on URL paths or headers. NLB operates at Layer 4 (TCP/UDP) for high-throughput, low-latency raw connections. GLB runs at Layer 3/4 and is used to deploy third-party virtual appliances.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'aws-autoscaling',
      question: 'Explain how AWS Auto Scaling works with EC2.',
      phrasings: [
        'How do you set up automatic scaling for EC2 instances?',
        'What is an AWS Auto Scaling Group?',
        'Explain scaling policies in AWS.'
      ],
      keywords: ['autoscaling', 'group', 'ec2', 'aws', 'scaling', 'policies', 'instances'],
      answerTemplate: 'An AWS Auto Scaling Group (ASG) manages EC2 pools based on defined parameters. It monitors application demand and triggers scaling policies (like target tracking CPU thresholds or metric triggers) to launch or terminate instances.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'aws-security',
      question: 'How do you secure data at rest and in transit in AWS?',
      phrasings: [
        'Explain AWS KMS and SSL in cloud security.',
        'How is encryption implemented across AWS resources?',
        'Describe AWS encryption best practices.'
      ],
      keywords: ['secure', 'encryption', 'kms', 'transit', 'rest', 'ssl', 'aws'],
      answerTemplate: 'For data at rest, I use AWS Key Management Service (KMS) to encrypt EBS, S3, RDS, and DynamoDB volumes. For data in transit, I enforce TLS/SSL protocol handshakes on ALB, CloudFront distributions, and API Gateway endpoints.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'aws-lambda',
      question: 'What is AWS Lambda and what are its scaling limitations?',
      phrasings: [
        'How does AWS serverless Lambda function work?',
        'Explain AWS Lambda limitations and cold starts.',
        'What are the timeout and memory limits of Lambda?'
      ],
      keywords: ['lambda', 'serverless', 'limits', 'timeout', 'cold', 'start', 'scaling'],
      answerTemplate: 'AWS Lambda is an event-driven serverless computing platform. Its limits include a maximum execution timeout of 15 minutes, cold start latencies on new container provisioning, and a default regional concurrency limit of 1,000 requests.',
      difficulty: 'Advanced'
    }
  ],
  docker: [
    {
      idPrefix: 'doc-vms',
      question: 'What is Docker and how does it differ from traditional VMs?',
      phrasings: [
        'Explain Docker compared to virtual machines.',
        'Why use Docker containers instead of full hypervisors?',
        'Tell me about Docker vs VMs.'
      ],
      keywords: ['docker', 'vms', 'virtual', 'machines', 'differ', 'containers', 'hypervisors'],
      answerTemplate: 'Docker is a containerization platform. Traditional VMs require a full guest OS and run on top of a hypervisor. Docker containers share the host operating system kernel and run as isolated processes in user space, saving memory and starting instantly.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'doc-imagecontainer',
      question: 'Explain the difference between a Docker image and a Docker container.',
      phrasings: [
        'What is a Docker image vs container?',
        'How does a container relate to an image in Docker?',
        'Describe Docker image layers and running containers.'
      ],
      keywords: ['difference', 'image', 'container', 'docker', 'layers', 'running'],
      answerTemplate: 'A Docker image is a read-only, static template containing application code, libraries, and runtime dependencies. A Docker container is a runtime instance of an image with a thin, writable layer on top, executing the processes defined by the image.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'doc-optimize',
      question: 'How do you optimize Dockerfile build cache and size?',
      phrasings: [
        'What are best practices for writing efficient Dockerfiles?',
        'How do you reduce Docker image size?',
        'How does Docker caching layer work?'
      ],
      keywords: ['optimize', 'dockerfile', 'cache', 'size', 'reduce', 'efficient', 'layers'],
      answerTemplate: 'I optimize by putting frequently changed instructions (like copying source code) at the bottom to preserve the build cache, using lightweight base images (like Alpine), chaining RUN instructions, and cleaning up package manager caches.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'doc-multistage',
      question: 'What are Docker multi-stage builds and why use them?',
      phrasings: [
        'Explain multi-stage Dockerfiles.',
        'How do multi-stage builds help in production Docker images?',
        'Why split Docker build into multiple stages?'
      ],
      keywords: ['multistage', 'multi-stage', 'builds', 'docker', 'production', 'size'],
      answerTemplate: 'Multi-stage builds use multiple `FROM` statements in a single Dockerfile. You compile the application in the first, heavy stage, then copy ONLY the compiled binaries or static assets into a slim, secure production base image, reducing image sizes.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'doc-networking',
      question: 'How does Docker networking work (bridge, host, none, overlay)?',
      phrasings: [
        'What are the default Docker network drivers?',
        'Explain Docker bridge vs host network mode.',
        'When do you use an overlay network in Docker?'
      ],
      keywords: ['networking', 'drivers', 'bridge', 'host', 'overlay', 'docker', 'none'],
      answerTemplate: 'Bridge is the default, providing private network isolation on a single host. Host mode removes isolation and shares the host\'s network interface directly. Overlay connects containers across multiple Docker hosts (Swarm). None disables network interfaces.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'doc-volumes',
      question: 'Explain Docker volume mounts vs bind mounts.',
      phrasings: [
        'What is a bind mount vs volume in Docker?',
        'How do you persist data in Docker containers?',
        'Describe Docker storage and persistence options.'
      ],
      keywords: ['volumes', 'bind', 'mounts', 'docker', 'persist', 'storage', 'data'],
      answerTemplate: 'Volumes are managed entirely by Docker and stored in a designated directory on the host; they are safer and recommended. Bind mounts mount any arbitrary file or directory on the host machine, depending directly on the host\'s filesystem structure.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'doc-securing',
      question: 'How do you secure Docker containers in production?',
      phrasings: [
        'What are security best practices for Docker?',
        'How do you run secure container workloads?',
        'How do you prevent container root escapes?'
      ],
      keywords: ['secure', 'security', 'docker', 'containers', 'root', 'escapes', 'best-practices'],
      answerTemplate: 'I secure by enforcing non-root container users, scanning images for vulnerabilities (using tools like Trivy), mounting filesystems as read-only, limiting CPU/memory limits, and disabling unnecessary Linux capabilities (e.g., dropping `--privileged`).',
      difficulty: 'Advanced'
    }
  ],
  kubernetes: [
    {
      idPrefix: 'k8s-controlplane',
      question: 'What are the core components of the Kubernetes control plane?',
      phrasings: [
        'Explain the role of API server, Etcd, Scheduler, and Controller Manager.',
        'How is the master node structured in Kubernetes?',
        'What is the architecture of Kubernetes control plane?'
      ],
      keywords: ['control', 'plane', 'kubernetes', 'k8s', 'etcd', 'scheduler', 'apiserver'],
      answerTemplate: 'The Kubernetes control plane includes: 1. `kube-apiserver` (gateway for API calls), 2. `etcd` (consistent, distributed key-value store), 3. `kube-scheduler` (assigns pods to nodes), and 4. `kube-controller-manager` (runs cluster controllers).',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'k8s-poddeploy',
      question: 'Explain the difference between a Kubernetes Pod, Deployment, and StatefulSet.',
      phrasings: [
        'What is a StatefulSet vs Deployment in k8s?',
        'Describe Kubernetes resource abstractions.',
        'When do you use a StatefulSet instead of a Deployment?'
      ],
      keywords: ['pod', 'deployment', 'statefulset', 'kubernetes', 'difference', 'stateless'],
      answerTemplate: 'A Pod is the smallest deployable unit. A Deployment manages stateless replica pools with rolling upgrades. A StatefulSet manages stateful workloads requiring stable network identifiers, persistent storage, and ordered deployment/scaling.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'k8s-dns',
      question: 'How does Kubernetes service discovery and DNS work?',
      phrasings: [
        'What is the role of CoreDNS in a k8s cluster?',
        'How do pods communicate with service names in Kubernetes?',
        'Explain internal networking DNS resolution in Kubernetes.'
      ],
      keywords: ['dns', 'discovery', 'service', 'coredns', 'kubernetes', 'k8s', 'pods'],
      answerTemplate: 'Kubernetes runs CoreDNS as a cluster-level service. When a Service is created, CoreDNS registers its name (e.g., `my-service.my-namespace.svc.cluster.local`) and maps it to the Service\'s virtual cluster IP, enabling internal DNS discovery.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'k8s-ingress',
      question: 'What is a Kubernetes Ingress controller vs a Service?',
      phrasings: [
        'Explain k8s Ingress and Services.',
        'How do you route external traffic into a Kubernetes cluster?',
        'What is the difference between NodePort, ClusterIP, and Ingress?'
      ],
      keywords: ['ingress', 'service', 'controller', 'kubernetes', 'traffic', 'routing', 'clusterip'],
      answerTemplate: 'A Service (like ClusterIP or NodePort) provides basic Layer 4 network routing to a set of pods. An Ingress is a Layer 7 routing layer (like Nginx) that inspects hostnames and URL paths to route traffic to the appropriate backend Services.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'k8s-scheduling',
      question: 'Explain Kubernetes scheduling and taint/toleration mechanisms.',
      phrasings: [
        'How does k8s scheduler decide where to run a pod?',
        'What are taints and tolerations in Kubernetes?',
        'How do you pin a pod to a specific Kubernetes node?'
      ],
      keywords: ['scheduling', 'taints', 'tolerations', 'kubernetes', 'scheduler', 'node'],
      answerTemplate: 'The scheduler checks node resources, node affinity, and taints/tolerations. Taints are applied to nodes to repel pods, while tolerations are applied to pods to allow them to schedule on tainted nodes, enabling dedicated node isolation.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'k8s-secrets',
      question: 'How do you handle secrets and config maps in Kubernetes?',
      phrasings: [
        'What is the difference between k8s Secrets and ConfigMaps?',
        'How do you inject sensitive parameters into Kubernetes pods?',
        'Explain mounting configuration files and environment secrets in k8s.'
      ],
      keywords: ['secrets', 'configmaps', 'kubernetes', 'inject', 'sensitive', 'mount'],
      answerTemplate: 'ConfigMaps store non-sensitive configuration data in plain text. Secrets store sensitive credentials (base64 encoded). Both can be injected into container pods as environment variables or mounted dynamically as configuration files.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'k8s-operators',
      question: 'What is a Kubernetes operator and how does it extend the API?',
      phrasings: [
        'Explain Kubernetes operator pattern.',
        'What are Custom Resource Definitions (CRDs) in k8s?',
        'How do Kubernetes custom controllers work?'
      ],
      keywords: ['operator', 'crd', 'kubernetes', 'extend', 'api', 'controller', 'custom'],
      answerTemplate: 'An operator is a method of packaging, deploying, and managing a Kubernetes application. It uses Custom Resource Definitions (CRDs) and custom controllers to implement specialized domain logic, automating human operational knowledge.',
      difficulty: 'Advanced'
    }
  ],
  terraform: [
    {
      idPrefix: 'tf-state',
      question: 'What is Terraform and how does it manage infrastructure state?',
      phrasings: [
        'What is terraform.tfstate file for?',
        'Explain the role of state in Terraform.',
        'Why does Terraform track infrastructure state?'
      ],
      keywords: ['terraform', 'state', 'tfstate', 'manage', 'infrastructure', 'track'],
      answerTemplate: 'Terraform is an Infrastructure as Code tool. It records the state of your infrastructure in a local or remote `terraform.tfstate` file, using it to map real-world cloud resources to your configuration files and calculate plans/modifications.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'tf-backends',
      question: 'How do you handle state locking and remote state backends?',
      phrasings: [
        'Why use remote state in Terraform?',
        'Explain state locking with DynamoDB and S3.',
        'Describe remote backends for Terraform collaboration.'
      ],
      keywords: ['locking', 'remote', 'backend', 'state', 's3', 'dynamodb', 'collaboration'],
      answerTemplate: 'I store state in remote backends like AWS S3 to support safe team collaboration. To prevent concurrent runs from corrupting state files, I use state locking, which is implemented with a database like AWS DynamoDB.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tf-modules',
      question: 'Explain Terraform modules and their benefits.',
      phrasings: [
        'What is a Terraform module?',
        'Why use modular structures in Terraform?',
        'Describe how to write reusable infrastructure modules.'
      ],
      keywords: ['modules', 'reusable', 'terraform', 'benefits', 'structure', 'dry'],
      answerTemplate: 'A Terraform module is a collection of `.tf` configuration files in a single directory. Modules allow you to package and reuse infrastructure patterns, promoting DRY principles and enforcing consistent security policies across environments.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tf-planapply',
      question: 'What is the difference between terraform plan and terraform apply?',
      phrasings: [
        'Explain terraform plan vs apply commands.',
        'What happens when you run terraform plan?',
        'Describe Terraform execution stages.'
      ],
      keywords: ['plan', 'apply', 'terraform', 'difference', 'execution', 'stages'],
      answerTemplate: '`terraform plan` performs a read-only dry-run, showing what resources will be created, modified, or destroyed. `terraform apply` executes the actions, calling the cloud provider APIs to reach the desired state.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'tf-secrets',
      question: 'How do you handle secrets or sensitive variables in Terraform?',
      phrasings: [
        'What is the best way to inject passwords in Terraform?',
        'Explain sensitive variables in Terraform.',
        'How to prevent leaking secrets in terraform state files?'
      ],
      keywords: ['secrets', 'sensitive', 'variables', 'terraform', 'inject', 'state', 'leaking'],
      answerTemplate: 'I mark input variables as `sensitive = true` to suppress their values in CLI output. I inject them using environment variables (prefixed with `TF_VAR_`) or fetch them dynamically using integration data sources (like AWS Secrets Manager).',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tf-provider',
      question: 'What is a Terraform provider and how does it work?',
      phrasings: [
        'Explain the role of providers in Terraform.',
        'How does Terraform communicate with cloud APIs?',
        'What is a terraform provider plugin?'
      ],
      keywords: ['provider', 'plugin', 'terraform', 'apis', 'communicate', 'registry'],
      answerTemplate: 'Providers are plugins that translate Terraform code into API calls for specific platforms (like AWS, Azure, GCP). They are downloaded dynamically from the Terraform Registry during the `terraform init` phase.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tf-drift',
      question: 'How do you resolve state drift in Terraform?',
      phrasings: [
        'What is infrastructure drift in Terraform?',
        'How do you detect and fix resources modified outside of Terraform?',
        'Explain terraform refresh and import commands.'
      ],
      keywords: ['drift', 'resolve', 'detect', 'refresh', 'import', 'outside', 'terraform'],
      answerTemplate: 'Drift occurs when cloud resources are modified outside of Terraform. I detect it using `terraform plan`. I resolve it either by updating my Terraform configurations to match the cloud state or by importing manual resources.',
      difficulty: 'Advanced'
    }
  ],
  jenkins: [
    {
      idPrefix: 'jen-jenkinsfile',
      question: 'What is a Jenkinsfile and explain declarative vs scripted pipelines.',
      phrasings: [
        'What is declarative vs scripted Jenkins pipelines?',
        'How do you define a CI/CD pipeline in Jenkins?',
        'Explain Jenkinsfile pipeline DSL syntax.'
      ],
      keywords: ['jenkinsfile', 'declarative', 'scripted', 'pipeline', 'jenkins', 'dsl', 'syntax'],
      answerTemplate: 'A Jenkinsfile contains the pipeline definition. Declarative pipelines use a strict, structured syntax (with `pipeline` and `stages` blocks) that is easier to read. Scripted pipelines use Groovy code, providing greater flexibility at the cost of complexity.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'jen-agents',
      question: 'How do you set up distributed builds using Jenkins agents?',
      phrasings: [
        'Explain Jenkins controller-agent architecture.',
        'How do you run concurrent pipelines on multiple nodes in Jenkins?',
        'What is a Jenkins build agent?'
      ],
      keywords: ['agents', 'distributed', 'builds', 'jenkins', 'controller', 'nodes', 'concurrent'],
      answerTemplate: 'Jenkins uses a controller-agent model. The controller schedules builds and hosts the UI, while external agents (running on distinct VMs or Docker containers) execute the actual build steps, enabling horizontal build scaling.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'jen-secrets',
      question: 'How do you secure secrets in Jenkins pipelines?',
      phrasings: [
        'How do you inject credentials in Jenkinsfile?',
        'Describe credentials binding in Jenkins.',
        'Explain securing API keys in Jenkins builds.'
      ],
      keywords: ['secrets', 'secure', 'credentials', 'binding', 'jenkins', 'pipeline', 'keys'],
      answerTemplate: 'I store secrets in the Jenkins Credentials store and inject them into pipelines using the Credentials Binding plugin. This hides sensitive values in console logs, preventing credential exposure during execution.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'jen-libraries',
      question: 'What is a Jenkins shared library and how is it used?',
      phrasings: [
        'How do you share pipeline code across multiple projects in Jenkins?',
        'Explain reusable pipelines with Jenkins shared libraries.',
        'What is a global pipeline library in Jenkins?'
      ],
      keywords: ['shared', 'library', 'reusable', 'jenkins', 'pipelines', 'groovy', 'share'],
      answerTemplate: 'A Jenkins shared library is a reusable repository of Groovy scripts that can be imported into multiple Jenkinsfiles. It lets you standardize build steps, slack alerts, and testing frameworks across all engineering teams.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'jen-triggers',
      question: 'How do you trigger Jenkins jobs automatically?',
      phrasings: [
        'How do you set up webhooks for Jenkins?',
        'How to start Jenkins pipeline on Git commit?',
        'Explain SCM polling and triggers in Jenkins.'
      ],
      keywords: ['trigger', 'jobs', 'webhooks', 'jenkins', 'commit', 'git', 'scm', 'polling'],
      answerTemplate: 'I configure Git webhooks (on GitHub/GitLab) that send HTTP POST requests to Jenkins upon commits or pull requests, triggering the pipeline instantly. Alternatively, I use cron schedules or SCM polling as fallbacks.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'jen-failures',
      question: 'How do you handle build pipeline failures and notifications?',
      phrasings: [
        'How do you send Slack alerts on Jenkins build failure?',
        'Explain post-actions block in Jenkins pipeline.',
        'What do you do when a Jenkins pipeline fails?'
      ],
      keywords: ['failures', 'notifications', 'slack', 'post-actions', 'jenkins', 'failure', 'alerts'],
      answerTemplate: 'I use the `post` block in declarative pipelines to define conditional stages: `success` or `failure`. This automatically triggers notifications via Slack webhooks or emails, keeping teams informed.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'jen-plugins',
      question: 'What is the purpose of Jenkins plugin management?',
      phrasings: [
        'Why are plugins essential to Jenkins?',
        'How do you manage Jenkins plugins securely?',
        'What is a plugin in Jenkins?'
      ],
      keywords: ['plugins', 'jenkins', 'management', 'plugin', 'securely', 'install'],
      answerTemplate: 'Plugins extend Jenkins to integrate with tools like Git, Docker, Kubernetes, AWS, and Slack. It\'s critical to update plugins regularly to fix security vulnerabilities and maintain stable pipeline integrations.',
      difficulty: 'Beginner'
    }
  ],
  git: [
    {
      idPrefix: 'git-mergerebase',
      question: 'Explain the difference between git merge and git rebase.',
      phrasings: [
        'When should you use git rebase vs merge?',
        'What are the pros and cons of merging and rebasing in Git?',
        'Explain Git merge vs rebase.'
      ],
      keywords: ['difference', 'merge', 'rebase', 'git', 'history', 'commits', 'branch'],
      answerTemplate: '`git merge` combines branches, creating a new merge commit and preserving the exact historical context. `git rebase` reapplies your commits on top of the target branch, rewriting history to produce a clean, linear git commit timeline.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'git-conflicts',
      question: 'How does git resolve merge conflicts?',
      phrasings: [
        'How do you fix a merge conflict in Git?',
        'Walk me through resolving conflicting code lines in Git.',
        'What steps do you take to resolve git conflict markers?'
      ],
      keywords: ['resolve', 'merge', 'conflicts', 'conflict', 'markers', 'git', 'fix'],
      answerTemplate: 'When Git cannot merge changes automatically, it inserts conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`). I open the files, select the correct lines, save, and then commit the resolved changes.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'git-fetchpull',
      question: 'What is the difference between git fetch and git pull?',
      phrasings: [
        'How does git fetch differ from git pull?',
        'What does git pull do behind the scenes?',
        'Explain git pull vs fetch.'
      ],
      keywords: ['difference', 'fetch', 'pull', 'git', 'behind', 'scenes', 'remote'],
      answerTemplate: '`git fetch` downloads metadata and commits from the remote repository to your local tracking branch but does not merge anything. `git pull` is a combination of `git fetch` followed immediately by a `git merge` into your current branch.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'git-reflog',
      question: 'How do you recover a deleted branch or commit using git reflog?',
      phrasings: [
        'What is git reflog and when is it useful?',
        'How do you recover lost commits in Git?',
        'Can you restore a deleted git commit?'
      ],
      keywords: ['recover', 'lost', 'commit', 'deleted', 'reflog', 'git', 'restore'],
      answerTemplate: '`git reflog` tracks every single action (commit, checkout, reset) performed locally. If a commit or branch is deleted, I search the reflog for its SHA-1 hash, and then checkout or cherry-pick it back.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'git-workflows',
      question: 'Explain the Git Flow vs Trunk-Based Development workflows.',
      phrasings: [
        'Describe branching strategies in Git.',
        'Compare Git Flow with Trunk Based Development.',
        'Which Git branching workflow do you prefer?'
      ],
      keywords: ['workflows', 'branching', 'git', 'flow', 'trunk-based', 'strategies', 'compare'],
      answerTemplate: 'Git Flow uses multiple long-lived branches (master, develop, feature, release) and is highly structured. Trunk-Based Development has developers merging short-lived feature branches directly into main trunk daily, enabling faster CI/CD.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'git-stash',
      question: 'What is git stash and when would you use it?',
      phrasings: [
        'How do you temporarily save uncommitted changes in Git?',
        'Explain git stash pop and apply.',
        'When do you stash in Git?'
      ],
      keywords: ['stash', 'temporarily', 'uncommitted', 'changes', 'pop', 'apply', 'git'],
      answerTemplate: '`git stash` temporarily shelves your local uncommitted changes, leaving you with a clean working directory. This is useful when you need to switch branches quickly to fix a hotfix, without committing half-finished work.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'git-cleanreset',
      question: 'How do you clean untracked files or reset changes in Git?',
      phrasings: [
        'Explain git clean and git reset.',
        'How do you discard uncommitted local modifications?',
        'What is the difference between soft, mixed, and hard resets in Git?'
      ],
      keywords: ['clean', 'reset', 'untracked', 'discard', 'modifications', 'soft', 'hard'],
      answerTemplate: 'I use `git checkout -- <file>` or `git restore` to discard changes in working files. I use `git clean -df` to delete untracked files and directories, and `git reset --hard` to completely discard all local modifications.',
      difficulty: 'Intermediate'
    }
  ],
  networking: [
    {
      idPrefix: 'net-osi',
      question: 'What is the OSI model and explain its 7 layers.',
      phrasings: [
        'Walk me through the layers of the OSI model.',
        'What is the difference between Layer 4 and Layer 7?',
        'Explain OSI networking layers.'
      ],
      keywords: ['osi', 'model', 'layers', 'physical', 'transport', 'application', 'routing'],
      answerTemplate: 'The OSI model has 7 layers: 1. Physical, 2. Data Link, 3. Network (IP, routers), 4. Transport (TCP/UDP), 5. Session, 6. Presentation, and 7. Application (HTTP, DNS). Layer 4 routes packets; Layer 7 handles application payloads.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'net-tcpudp',
      question: 'Explain the difference between TCP and UDP protocols.',
      phrasings: [
        'What is TCP vs UDP?',
        'When should you use UDP instead of TCP?',
        'Compare connection-oriented and connectionless network protocols.'
      ],
      keywords: ['tcp', 'udp', 'protocols', 'difference', 'connectionless', 'handshake'],
      answerTemplate: 'TCP is a connection-oriented, reliable protocol that guarantees in-order packet delivery using acknowledgments and flow control. UDP is a connectionless, lightweight protocol that sends packets without verifying delivery, prioritizing speed.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'net-dns',
      question: 'How does DNS resolution work?',
      phrasings: [
        'What happens when you type a URL into a browser?',
        'Walk me through the DNS lookup process.',
        'Explain recursive and authoritative DNS servers.'
      ],
      keywords: ['dns', 'resolution', 'lookup', 'recursive', 'authoritative', 'browser', 'root'],
      answerTemplate: 'Your system queries a local recursive resolver. If not cached, the resolver queries the Root server, then the Top-Level Domain (TLD) server (like `.com`), and finally the Authoritative DNS server to retrieve the IP address.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'net-handshake',
      question: 'What is the purpose of the 3-way handshake in TCP?',
      phrasings: [
        'Explain SYN, SYN-ACK, ACK in TCP.',
        'How does TCP establish a connection?',
        'What is TCP triple handshake?'
      ],
      keywords: ['handshake', 'tcp', 'syn', 'syn-ack', 'ack', 'establish', 'connection'],
      answerTemplate: 'The TCP three-way handshake establishes a reliable connection: 1. Client sends a `SYN` packet to synchronize, 2. Server responds with a `SYN-ACK` to acknowledge and sync, 3. Client sends an `ACK` to confirm connection.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'net-http',
      question: 'What is the difference between HTTP and HTTPS?',
      phrasings: [
        'Why is HTTPS more secure than HTTP?',
        'How does SSL/TLS encryption work in web browsing?',
        'What is port 80 vs port 443?'
      ],
      keywords: ['http', 'https', 'secure', 'ssl', 'tls', 'encryption', 'port', '443'],
      answerTemplate: 'HTTP transfers data in cleartext over port 80, making it vulnerable to interception. HTTPS encrypts data in transit over port 443 using SSL/TLS protocols, ensuring data privacy, integrity, and server authentication.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'net-cidr',
      question: 'Explain how CIDR notation and subnetting work.',
      phrasings: [
        'What does /24 mean in an IP address range?',
        'How do you calculate subnets and IP ranges?',
        'Explain CIDR routing.'
      ],
      keywords: ['cidr', 'notation', 'subnetting', 'ip', 'range', 'mask', 'routing'],
      answerTemplate: 'CIDR notation (like `10.0.0.0/24`) defines an IP address range. The `/24` represents the subnet mask, indicating that the first 24 bits are fixed for the network ID, leaving 8 bits for up to 256 host addresses.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'net-nat',
      question: 'What is a NAT gateway and why is it used?',
      phrasings: [
        'How do private subnets access the internet?',
        'Explain Network Address Translation in cloud computing.',
        'Why use NAT instead of assigning public IPs?'
      ],
      keywords: ['nat', 'gateway', 'network', 'translation', 'private', 'subnets', 'internet'],
      answerTemplate: 'A NAT (Network Address Translation) Gateway allows instances in a private subnet to connect to the internet for updates while blocking incoming, unsolicited connections from the public internet, securing the servers.',
      difficulty: 'Intermediate'
    }
  ],
  cicd: [
    {
      idPrefix: 'cicd-def',
      question: 'What is the difference between Continuous Integration and Continuous Deployment?',
      phrasings: [
        'Explain CI vs CD.',
        'What is Continuous Delivery vs Continuous Deployment?',
        'Describe the stages of a modern pipeline.'
      ],
      keywords: ['difference', 'ci', 'cd', 'continuous', 'integration', 'deployment', 'delivery'],
      answerTemplate: 'Continuous Integration (CI) automates building, testing, and merging code into a shared branch. Continuous Delivery automates release preparation, while Continuous Deployment (CD) automatically deploys verified code directly to production.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'cicd-build',
      question: 'How do you build a robust and secure CI/CD pipeline from scratch?',
      phrasings: [
        'What stages should be in a production build pipeline?',
        'Describe designing an automated deployment pipeline.',
        'How do you secure a CI/CD process?'
      ],
      keywords: ['robust', 'secure', 'pipeline', 'scratch', 'stages', 'designing', 'build'],
      answerTemplate: 'A production pipeline should follow these stages: 1. Code Lint & Unit Test, 2. Security scan (SAST), 3. Container Build, 4. Artifact scanning and signing, 5. Deploy to staging, 6. Integration tests, and 7. Rollout to production with rollback checks.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'cicd-bluegreen',
      question: 'Explain the canary deployment pattern vs blue-green deployment.',
      phrasings: [
        'What is canary vs blue-green deployment?',
        'How do you release high-traffic services safely?',
        'Describe rollback patterns in cloud deployments.'
      ],
      keywords: ['canary', 'blue-green', 'deployment', 'pattern', 'release', 'traffic', 'rollout'],
      answerTemplate: 'Blue-Green runs two identical production environments (Blue is active, Green is new). Traffic switches instantly via the load balancer. Canary rolls out the change to a tiny fraction of users (e.g. 5%) first, monitoring metrics before proceeding.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'cicd-rollbacks',
      question: 'What are deployment gates and automated rollbacks in CI/CD?',
      phrasings: [
        'How does a pipeline auto-rollback when a release fails?',
        'What are pipeline quality gates?',
        'How do you prevent buggy code from reaching users automatically?'
      ],
      keywords: ['rollbacks', 'gates', 'automated', 'rollback', 'quality', 'failures', 'metrics'],
      answerTemplate: 'Quality gates are automated validation checks (e.g., test pass rates, security thresholds) that code must clear. Automated rollbacks monitor production health (like error rates or latency spike metrics) and immediately revert a release if a threshold is crossed.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'cicd-secscan',
      question: 'How do you integrate security scanning (SAST/DAST) into CI/CD?',
      phrasings: [
        'What is SAST vs DAST in pipelines?',
        'How do you scan code for vulnerabilities in CI/CD?',
        'Describe DevSecOps security integrations.'
      ],
      keywords: ['security', 'scanning', 'sast', 'dast', 'pipelines', 'vulnerabilities', 'devsecops'],
      answerTemplate: 'SAST (Static Application Security Testing) analyzes raw source code for vulnerabilities during development builds. DAST (Dynamic Application Security Testing) scans the running application externally, finding runtime weaknesses.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'cicd-artifacts',
      question: 'What is artifact management and why is it important in pipelines?',
      phrasings: [
        'Why use Artifactory or Nexus in CI/CD?',
        'What is a software artifact registry?',
        'Why do we version compile packages?'
      ],
      keywords: ['artifact', 'registry', 'management', 'artifactory', 'version', 'packages', 'nexus'],
      answerTemplate: 'Artifact management involves storing and versioning compiled packages, libraries, or Docker images in registries like Nexus, JFrog Artifactory, or AWS ECR. This guarantees consistent, reproducible builds and prevents tampering.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'cicd-dbmigrations',
      question: 'How do you handle database schema migrations in a CI/CD pipeline?',
      phrasings: [
        'What is the best way to run database migrations during deployment?',
        'How do you deploy schema changes without downtime?',
        'Describe database migration best practices in DevOps.'
      ],
      keywords: ['database', 'migrations', 'schema', 'deployment', 'downtime', 'best-practices', 'flyway'],
      answerTemplate: 'I handle database schema migrations using tools like Flyway or Liquibase. Migrations must be backwards-compatible (expand and contract pattern) so that old and new versions of the application can run simultaneously during rolling updates.',
      difficulty: 'Advanced'
    }
  ],
  monitoring: [
    {
      idPrefix: 'mon-goldensignals',
      question: 'What are the "Four Golden Signals" of monitoring?',
      phrasings: [
        'Name the four golden signals in SRE monitoring.',
        'What metrics are most important for monitoring service health?',
        'Explain Latency, Traffic, Errors, and Saturation.'
      ],
      keywords: ['golden', 'signals', 'monitoring', 'latency', 'traffic', 'errors', 'saturation'],
      answerTemplate: 'The Four Golden Signals are: 1. Latency (time to service a request), 2. Traffic (demand on the system), 3. Errors (rate of failed requests), and 4. Saturation (how "full" the service resources are).',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'mon-threepillars',
      question: 'Explain the difference between metrics, logs, and traces.',
      phrasings: [
        'What are the three pillars of observability?',
        'How do logs, metrics, and traces compare?',
        'What is observability in cloud computing?'
      ],
      keywords: ['pillars', 'observability', 'metrics', 'logs', 'traces', 'compare', 'telemetry'],
      answerTemplate: 'Metrics are numeric values aggregated over time (e.g. CPU load). Logs are timestamped records of specific discrete events. Traces follow a single transaction path across multiple distributed services.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'mon-prometheus',
      question: 'How does Prometheus pull-based monitoring differ from push-based systems?',
      phrasings: [
        'Why does Prometheus use pull mechanism?',
        'What is push vs pull monitoring?',
        'How does Prometheus collect metrics?'
      ],
      keywords: ['prometheus', 'pull', 'push', 'monitoring', 'metrics', 'collect', 'differ'],
      answerTemplate: 'Prometheus uses a pull model, actively scraping HTTP endpoints (like `/metrics`) on targets. Push-based systems require agents to send metrics to a collector. Pull models simplify target tracking and protect collectors from traffic spikes.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'mon-logging',
      question: 'What is structured logging and why is it essential?',
      phrasings: [
        'Why should we write logs in JSON format?',
        'What is structured vs unstructured logging?',
        'How do logs help in distributed debugging?'
      ],
      keywords: ['structured', 'logging', 'logs', 'json', 'format', 'debugging', 'unstructured'],
      answerTemplate: 'Structured logging writes log statements in a consistent machine-readable format like JSON. This enables centralized logging search engines (such as Elasticsearch or Datadog) to parse, filter, and index log fields instantly.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'mon-alertfatigue',
      question: 'How do you set up alert thresholds to prevent alert fatigue?',
      phrasings: [
        'What are best practices for engineering alerting rules?',
        'How do you avoid getting paged for non-critical errors?',
        'What makes an alert actionable?'
      ],
      keywords: ['alert', 'fatigue', 'thresholds', 'alerting', 'actionable', 'paged', 'rules'],
      answerTemplate: 'I set alerts on customer-facing symptoms (like high error rates or latency SLO breaches) rather than internal causes (like CPU spikes). Alerts must be actionable and come with clear playbooks, reducing alert fatigue.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'mon-tracing',
      question: 'What is distributed tracing and how does it work?',
      phrasings: [
        'How do you debug slow transactions in microservices?',
        'Explain trace and span IDs in OpenTelemetry.',
        'Describe distributed tracing patterns.'
      ],
      keywords: ['tracing', 'distributed', 'microservices', 'span', 'ids', 'opentelemetry', 'debug'],
      answerTemplate: 'Distributed tracing tracks requests across service boundaries by propagating metadata (Trace and Span IDs) in HTTP headers. This visualizes call hierarchies, helping isolate downstream bottlenecks.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'mon-grafana',
      question: 'Explain the role of Grafana in a monitoring stack.',
      phrasings: [
        'What is Grafana used for?',
        'How does Grafana integrate with Prometheus?',
        'How do you build executive dashboards for service uptime?'
      ],
      keywords: ['grafana', 'role', 'monitoring', 'dashboards', 'prometheus', 'visualize', 'uptime'],
      answerTemplate: 'Grafana is an open-source analytics and visualization platform. It connects to datasources like Prometheus or Elasticsearch, allowing teams to build real-time visual dashboards and set up threshold alerts.',
      difficulty: 'Beginner'
    }
  ],
  sre: [
    {
      idPrefix: 'sre-slos',
      question: 'What is an SLA, SLO, and SLI in SRE?',
      phrasings: [
        'Explain service level agreements, objectives, and indicators.',
        'How do you define SLOs and SLIs for an API?',
        'What is SLA vs SLO vs SLI?'
      ],
      keywords: ['sla', 'slo', 'sli', 'sre', 'level', 'objectives', 'indicators'],
      answerTemplate: 'SLI (Service Level Indicator) is a real-time metric (e.g. error rate). SLO (Service Level Objective) is the target reliability goal (e.g. error rate < 0.1%). SLA (Service Level Agreement) is the legal contract with customers detailing penalties for missing targets.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'sre-errorbudget',
      question: 'Explain the concept of an Error Budget.',
      phrasings: [
        'What is an error budget in SRE?',
        'How does error budget balance feature speed and reliability?',
        'What happens when an error budget is exhausted?'
      ],
      keywords: ['error', 'budget', 'reliability', 'sre', 'exhausted', 'features', 'speed'],
      answerTemplate: 'An error budget is the allowed unreliability of a service (1 minus SLO; e.g. a 99.9% SLO leaves 0.1% budget). It balances speed and reliability: if the budget is full, you ship features; if exhausted, you halt releases and focus on stability.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'sre-toil',
      question: 'What is toil in SRE and how do you reduce it?',
      phrasings: [
        'How do you define toil?',
        'What steps do you take to eliminate manual operations work?',
        'Explain SRE goal of reducing manual work.'
      ],
      keywords: ['toil', 'manual', 'operations', 'reduce', 'eliminate', 'sre', 'automation'],
      answerTemplate: 'Toil is administrative, manual, repetitive work that has no long-term value and scales linearly with service growth. SRE teams aim to spend at least 50% of their time on engineering to automate and eliminate toil.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sre-postmortem',
      question: 'How do you conduct a blameless post-mortem?',
      phrasings: [
        'What is a blameless post-mortem?',
        'Describe incident root cause analysis best practices.',
        'How do you write a post-mortem report?'
      ],
      keywords: ['blameless', 'post-mortem', 'incident', 'root', 'analysis', 'report', 'playbook'],
      answerTemplate: 'A blameless post-mortem assumes that engineers act with good intentions. It focuses on identifying systemic failures (lack of guardrails or bad automation) and defining actionable items to prevent the incident from happening again.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'sre-chaos',
      question: 'What is chaos engineering and why is it practiced?',
      phrasings: [
        'Explain Chaos Engineering concepts.',
        'Why would you deliberately shut down servers in production?',
        'Describe Chaos Monkey and game days.'
      ],
      keywords: ['chaos', 'engineering', 'production', 'resilience', 'game-days', 'failure', 'monkey'],
      answerTemplate: 'Chaos engineering is the discipline of experimenting on a system in production to build confidence in its capability to withstand turbulent conditions. We deliberately inject failures (like killing nodes) to verify auto-healing and failovers.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sre-oncall',
      question: 'How do you handle on-call rotations and incident response?',
      phrasings: [
        'Describe your incident management process.',
        'How do you handle high-severity production outages?',
        'What is your approach to on-call duty?'
      ],
      keywords: ['on-call', 'rotations', 'incident', 'response', 'outages', 'severity', 'escalation'],
      answerTemplate: 'On-call rotations must be structured with clear escalation paths and healthy shift limits. During an incident, our priority is mitigation (restoring service via rollback or restart) first, followed by diagnostics and write-ups.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'sre-circuitbreaker',
      question: 'What is the "circuit breaker" pattern in system reliability?',
      phrasings: [
        'Explain the circuit breaker design pattern.',
        'How does a circuit breaker protect cascading failures?',
        'When do you use circuit breaker in microservices?'
      ],
      keywords: ['circuit', 'breaker', 'reliability', 'failures', 'microservices', 'cascading', 'fallback'],
      answerTemplate: 'The Circuit Breaker pattern prevents cascading failures. If a downstream service fails repeatedly, the breaker "trips" open, returning cached or fallback responses instantly and allowing the failing service time to recover.',
      difficulty: 'Advanced'
    }
  ],
  troubleshooting: [
    {
      idPrefix: 'tro-cpu',
      question: 'How do you diagnose high CPU usage on a production Linux server?',
      phrasings: [
        'How to investigate high CPU load in Linux?',
        'What steps do you take if a server CPU spikes to 100%?',
        'What commands do you run to find CPU-hogging processes?'
      ],
      keywords: ['diagnose', 'cpu', 'usage', 'linux', 'spikes', 'commands', 'top', 'perf'],
      answerTemplate: 'I run `top` or `htop` to identify CPU-hogging processes. I check `vmstat` to observe context switching, and use `strace` or `perf` on the offending Process ID to diagnose why it is spinning.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tro-504',
      question: 'How do you troubleshoot a 504 Gateway Timeout error?',
      phrasings: [
        'What does a 504 Gateway Timeout mean and how do you resolve it?',
        'How do you debug a slow backend behind an Nginx proxy?',
        'How do you troubleshoot HTTP 504 status code?'
      ],
      keywords: ['troubleshoot', '504', 'gateway', 'timeout', 'nginx', 'backend', 'debug', 'proxy'],
      answerTemplate: 'A 504 error means the gateway proxy (like Nginx or ALB) timed out waiting for the upstream backend to respond. I inspect backend application logs, database CPU load, and network latency to find the root bottleneck.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tro-oom',
      question: 'What steps do you take to resolve an out-of-memory (OOM) crash?',
      phrasings: [
        'How do you investigate why Linux kernel killed a process?',
        'How to debug Out Of Memory Killer logs?',
        'What do you do when a service crashes due to memory limits?'
      ],
      keywords: ['steps', 'oom', 'out-of-memory', 'crash', 'killer', 'logs', 'dmesg', 'heap'],
      answerTemplate: 'I check system logs using `dmesg -T | grep -i oom` to verify if the Linux OOM Killer terminated the process. I then analyze application heap dumps to find memory leaks or configure appropriate memory limits and swap.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tro-slowqueries',
      question: 'How do you investigate slow database queries?',
      phrasings: [
        'How do you optimize slow SQL statements?',
        'Explain EXPLAIN ANALYZE in database performance.',
        'How to debug database query performance bottlenecks?'
      ],
      keywords: ['investigate', 'slow', 'queries', 'database', 'explain', 'optimize', 'index'],
      answerTemplate: 'I check the database slow query log, then run `EXPLAIN` or `EXPLAIN ANALYZE` on the query to analyze its execution plan. I look for missing indexes, full table scans, or bad joins, and optimize accordingly.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'tro-crashloop',
      question: 'What do you do if a service deployment is stuck in a crash loop?',
      phrasings: [
        'How do you debug Kubernetes CrashLoopBackOff?',
        'What steps to take when a container keeps restarting?',
        'How to read logs of a crashed k8s pod?'
      ],
      keywords: ['crashloopbackoff', 'container', 'restarting', 'crashed', 'logs', 'kubernetes', 'k8s'],
      answerTemplate: 'I run `kubectl describe pod` to check for resource limits, bad environment variables, or failing probes. I then inspect the previous container logs using `kubectl logs <pod> --previous` to read the exit crash messages.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'tro-interconnect',
      question: 'How do you debug a network connectivity issue between two microservices?',
      phrasings: [
        'How to check if two servers can communicate?',
        'What tools do you use to troubleshoot network blockages?',
        'Explain telnet, nc, and tcpdump in network debugging.'
      ],
      keywords: ['debug', 'network', 'connectivity', 'microservices', 'telnet', 'nc', 'ping', 'curl'],
      answerTemplate: 'I test physical routing using `ping` or `traceroute`. I then use `nc` or `telnet` to check port access, verify dns resolution with `dig`, and check firewall/security-groups settings to identify network blockages.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'tro-methodology',
      question: 'Describe your general debugging/troubleshooting methodology.',
      phrasings: [
        'How do you approach a complex technical problem?',
        'What is your step-by-step troubleshooting workflow?',
        'How do you resolve production issues efficiently?'
      ],
      keywords: ['debugging', 'troubleshooting', 'methodology', 'workflow', 'approach', 'isolate'],
      answerTemplate: 'My methodology is scientific and iterative: 1. Isolate symptoms using logs/metrics, 2. Reproduce the bug in staging, 3. Formulate hypotheses and test them, 4. Implement a clean fix, and 5. Verify the fix in production.',
      difficulty: 'Advanced'
    }
  ],
  security: [
    {
      idPrefix: 'sec-leastprivilege',
      question: 'What is the principle of least privilege and how is it implemented?',
      phrasings: [
        'Explain least privilege access control.',
        'How do you implement secure authorization policies?',
        'What is least privilege in cloud configurations?'
      ],
      keywords: ['principle', 'least', 'privilege', 'access', 'authorization', 'policies'],
      answerTemplate: 'The principle of least privilege states that users or services should only have the minimum permissions necessary to complete their tasks. I implement this using granular IAM roles and strict role-based access control (RBAC).',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'sec-encryption',
      question: 'Explain the difference between symmetric and asymmetric encryption.',
      phrasings: [
        'What is symmetric vs asymmetric cryptography?',
        'Compare public-private keys and shared secret encryption.',
        'How does modern encryption work?'
      ],
      keywords: ['symmetric', 'asymmetric', 'encryption', 'cryptography', 'keys', 'shared'],
      answerTemplate: 'Symmetric encryption uses a single shared key for both encryption and decryption, making it fast. Asymmetric encryption uses a public-private key pair; public encrypts, private decrypts, which is slower but highly secure.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'sec-sqli',
      question: 'What is SQL injection and how do you prevent it?',
      phrasings: [
        'How does SQL injection occur?',
        'Explain parameterized queries in database security.',
        'How do you secure your code against SQLi?'
      ],
      keywords: ['sql', 'injection', 'prevent', 'sqli', 'parameterized', 'queries', 'orm'],
      answerTemplate: 'SQL injection occurs when untrusted user input is concatenated directly into SQL queries, letting attackers execute arbitrary commands. I prevent it by using parameterized queries, ORM frameworks, and escaping input.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'sec-oauth',
      question: 'How does OAuth 2.0 work?',
      phrasings: [
        'Explain the OAuth authorization code flow.',
        'What are access tokens, refresh tokens, and authorization servers?',
        'Describe modern third-party login flows.'
      ],
      keywords: ['oauth', 'flow', 'tokens', 'authorization', 'login', 'access', 'identity'],
      answerTemplate: 'OAuth 2.0 is an authorization framework. In Authorization Code flow, the client redirects the user to the auth server, receives an authorization code, and exchanges it for an access token to access the resource server.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sec-ddos',
      question: 'What is a DDoS attack and how do you mitigate it?',
      phrasings: [
        'How do you protect applications from Distributed Denial of Service?',
        'Explain DDoS mitigation strategies.',
        'What are cloud tools for rate limiting and firewalling?'
      ],
      keywords: ['ddos', 'mitigate', 'denial', 'service', 'waf', 'rate', 'limiting', 'cdn'],
      answerTemplate: 'A DDoS attack floods a network with malicious traffic. I mitigate it using firewalls, rate limiting, Content Delivery Networks (CDNs like CloudFront/Cloudflare), and cloud WAF (Web Application Firewall) tools.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'sec-vulnpatch',
      question: 'How do you handle security vulnerability patching in dependencies?',
      phrasings: [
        'How do you manage dependency vulnerabilities?',
        'What is your approach to upgrading third-party packages securely?',
        'Explain dependency scanning using Snyk or Dependabot.'
      ],
      keywords: ['patching', 'dependencies', 'vulnerability', 'snyk', 'dependabot', 'npm', 'audit'],
      answerTemplate: 'I integrate automated security scanners (like Dependabot, Snyk, or `npm audit`) into our pipelines. When a vulnerable dependency is identified, we review release notes, test upgraded versions, and merge security patches.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'sec-zerotrust',
      question: 'What is zero-trust network architecture?',
      phrasings: [
        'Explain the core pillars of zero-trust network.',
        'What does "never trust, always verify" mean?',
        'Describe secure enterprise network designs.'
      ],
      keywords: ['zero-trust', 'network', 'verify', 'architecture', 'identity', 'perimeter'],
      answerTemplate: 'Zero-trust is a security model based on the premise of "never trust, always verify." It assumes that threats exist everywhere, requiring authentication, authorization, and network segmentation for every request.',
      difficulty: 'Advanced'
    }
  ],
  cloud: [
    {
      idPrefix: 'cld-multicloud',
      question: 'What is multi-cloud strategy and what are its pros and cons?',
      phrasings: [
        'Why would an organization choose a multi-cloud architecture?',
        'Describe the trade-offs of deploying to multiple cloud providers.',
        'Explain AWS, GCP, and Azure multi-cloud setups.'
      ],
      keywords: ['multi-cloud', 'pros', 'cons', 'architecture', 'trade-offs', 'providers'],
      answerTemplate: 'A multi-cloud strategy uses multiple cloud providers (like AWS, GCP, Azure) to run workloads. Pros: avoids vendor lock-in, optimizes pricing, and improves reliability. Cons: increases operational complexity and network egress costs.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'cld-iaas',
      question: 'Explain the difference between IaaS, PaaS, and SaaS.',
      phrasings: [
        'Compare Infrastructure, Platform, and Software as a Service.',
        'What is IaaS vs PaaS vs SaaS?',
        'Explain AWS EC2, Heroku, and Google Workspace in cloud models.'
      ],
      keywords: ['iaas', 'paas', 'saas', 'cloud', 'models', 'compare'],
      answerTemplate: 'IaaS provides raw infrastructure (servers, storage; e.g. EC2). PaaS provides a managed platform for application deployment (e.g. Heroku). SaaS provides fully-managed end-user applications (e.g. Google Workspace).',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'cld-edge',
      question: 'How does edge computing differ from traditional cloud computing?',
      phrasings: [
        'What is edge computing and when is it used?',
        'Describe CDN edge workers in modern web architectures.',
        'How does computing at the edge reduce latency?'
      ],
      keywords: ['edge', 'computing', 'latency', 'cdn', 'workers', 'traditional'],
      answerTemplate: 'Traditional cloud computing processes data in a centralized, remote data center. Edge computing moves processing physically closer to the user (e.g., in CDN edge locations), reducing latency and bandwidth usage.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'cld-cloudnative',
      question: 'What are cloud-native applications and their characteristics?',
      phrasings: [
        'What does it mean for an application to be cloud-native?',
        'Explain cloud-native architecture principles.',
        'Describe microservices and stateless containers in cloud.'
      ],
      keywords: ['cloud-native', 'characteristics', 'architecture', 'microservices', 'containers'],
      answerTemplate: 'Cloud-native applications are designed from the ground up to run in public clouds. Key characteristics include microservices, containerization, statelessness, automatic scaling, and infrastructure managed via declarative code.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'cld-cost',
      question: 'How do you optimize and reduce cloud infrastructure costs?',
      phrasings: [
        'What is FinOps and how to cut down AWS/GCP bills?',
        'Describe cloud cost-reduction strategies.',
        'How do you find and eliminate orphaned cloud resources?'
      ],
      keywords: ['optimize', 'reduce', 'costs', 'cost', 'finops', 'bills', 'orphaned', 'reserved'],
      answerTemplate: 'I optimize costs by deleting orphaned resources (volumes, elastic IPs), rightsizing underutilized VMs, utilizing spot instances for dev environments, purchasing reserved savings plans, and automating start/stop schedules.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'cld-serverless',
      question: 'Explain serverless architecture and its use cases.',
      phrasings: [
        'What is serverless computing?',
        'Describe when to choose serverless over traditional servers.',
        'What are pros and cons of serverless functions?'
      ],
      keywords: ['serverless', 'computing', 'architecture', 'cases', 'functions', 'billing'],
      answerTemplate: 'Serverless computing (like Lambda, Cloud Functions) lets developers run code without managing physical or virtual servers. It offers pay-per-use billing and automatic scaling. Best use cases include webhooks and background workers.',
      difficulty: 'Intermediate'
    },
    {
      idPrefix: 'cld-lockin',
      question: 'What is cloud vendor lock-in and how do you minimize it?',
      phrasings: [
        'How to prevent being locked into a single cloud provider?',
        'What strategies ensure application portability across clouds?',
        'Why use open-source cloud tools?'
      ],
      keywords: ['lock-in', 'minimize', 'portability', 'open-source', 'vendor', 'cloud'],
      answerTemplate: 'Vendor lock-in occurs when an application depends heavily on cloud-specific proprietary tools. I minimize it by using open-source, portable equivalents like Kubernetes for containers, Docker, and Terraform for multi-provider deployments.',
      difficulty: 'Advanced'
    }
  ],
  system_design: [
    {
      idPrefix: 'sys-microservices',
      question: 'How do you design a highly scalable microservices architecture?',
      phrasings: [
        'What are the core design principles of microservices?',
        'Describe microservice design and decomposition.',
        'How do microservices communicate scale-up?'
      ],
      keywords: ['microservices', 'architecture', 'scalable', 'design', 'decomposition'],
      answerTemplate: 'I design microservices by: 1. Decomposing by business capabilities, 2. Enforcing a "database per service" rule, 3. Implementing asynchronous communication (event-driven brokers), and 4. Routing via API Gateways.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sys-scaling',
      question: 'What is horizontal vs vertical scaling?',
      phrasings: [
        'Compare scaling out with scaling up.',
        'What does it mean to scale horizontally?',
        'How do you scale databases horizontally?'
      ],
      keywords: ['horizontal', 'vertical', 'scaling', 'out', 'up', 'databases'],
      answerTemplate: 'Vertical scaling (scaling up) means adding more power (CPU, RAM) to a single server, which has hardware limits. Horizontal scaling (scaling out) means adding more machines to the pool, which can scale almost infinitely.',
      difficulty: 'Beginner'
    },
    {
      idPrefix: 'sys-caching',
      question: 'Explain caching strategies (write-through, write-behind, cache-aside).',
      phrasings: [
        'What are cache-aside, write-through, and write-behind patterns?',
        'How does caching improve database response times?',
        'Which caching strategy is best for high-traffic read applications?'
      ],
      keywords: ['caching', 'strategies', 'cache-aside', 'write-through', 'write-behind', 'database'],
      answerTemplate: 'Cache-Aside: app queries cache, falls back to DB on miss, then updates cache. Write-Through: app writes to cache, which immediately writes to DB. Write-Behind (Write-Back): app writes to cache, DB updates later asynchronously.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sys-sharding',
      question: 'What is database sharding and when is it needed?',
      phrasings: [
        'Explain horizontal partitioning in databases.',
        'How do you split database tables across multiple machines?',
        'Describe sharding keys and database partition scaling.'
      ],
      keywords: ['sharding', 'database', 'partitioning', 'horizontal', 'keys', 'scale'],
      answerTemplate: 'Database sharding is horizontal partitioning of a database, splitting rows across distinct database instances using a shard key. It is needed when the write volume or size of the database exceeds a single instance capacity.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sys-cap',
      question: 'Explain CAP theorem and how it guides database selection.',
      phrasings: [
        'What is CAP theorem in distributed systems?',
        'Describe Consistency, Availability, and Partition Tolerance.',
        'How do you choose between SQL and NoSQL based on CAP?'
      ],
      keywords: ['cap', 'theorem', 'consistency', 'availability', 'partition', 'nosql'],
      answerTemplate: 'CAP theorem states that a distributed system can guarantee at most two out of three: Consistency, Availability, and Partition Tolerance. Since physical partitions can fail (P), we must choose between Consistency (CP) or Availability (AP).',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sys-queues',
      question: 'How do you design a resilient message queue system?',
      phrasings: [
        'What are the key requirements for a resilient publisher-subscriber design?',
        'How do you handle message delivery guarantees (at-least-once)?',
        'Describe designing message brokers like Kafka or RabbitMQ.'
      ],
      keywords: ['message', 'queue', 'resilient', 'kafka', 'rabbitmq', 'delivery', 'guarantees'],
      answerTemplate: 'I design resilience using persistent message storage, publisher acknowledgments, consumer tracking offsets, dead-letter queues (DLQ) for failed messages, and consumer idempotency to handle retries.',
      difficulty: 'Advanced'
    },
    {
      idPrefix: 'sys-loadbalancer',
      question: 'What is a load balancer and how do different algorithms work?',
      phrasings: [
        'What are load balancing algorithms?',
        'Compare Round Robin and Least Connections routing.',
        'How does load balancer distribute web traffic?'
      ],
      keywords: ['load', 'balancer', 'algorithms', 'round-robin', 'connections', 'routing', 'distribute'],
      answerTemplate: 'A load balancer distributes traffic across a pool of servers. Algorithms include: Round Robin (sequential), Least Connections (routes to server with fewest active sessions), and IP Hash (routes based on client IP for stickiness).',
      difficulty: 'Intermediate'
    }
  ]
};

// Helper to dynamically expand questions into 15-20+ realistic spoken variations,
// including interviewer speech patterns, filler words, and incomplete streaming phrases.
function generateVariations(question: string, phrasings: string[], keywords: string[]): string[] {
  const vars = new Set<string>();
  
  // 1. Core questions
  vars.add(question);
  phrasings.forEach(p => vars.add(p));
  
  // 2. Interviewer speech patterns
  const speechPatterns = [
    "Can you walk me through",
    "Suppose I ask you",
    "Imagine a scenario where",
    "Let's say",
    "Tell me how",
    "What happens if",
    "Why would you",
    "When would you",
    "How would you describe",
    "What exactly is",
    "What do you know about",
    "Why is it important to",
    "Have you worked with",
    "Tell me about"
  ];
  
  // Prepend patterns to the phrasings
  phrasings.forEach((p, idx) => {
    const pattern = speechPatterns[idx % speechPatterns.length];
    
    const lowerP = p.toLowerCase();
    if (lowerP.startsWith("what is ") || lowerP.startsWith("explain ") || lowerP.startsWith("how to ")) {
      vars.add(`${pattern} ${p.charAt(0).toLowerCase() + p.slice(1)}`);
    } else {
      vars.add(`${pattern} ${p}`);
    }
  });

  // 3. Filler word additions
  const fillers = [
    "So basically",
    "Okay like",
    "Alright so",
    "Actually",
    "Hmm",
    "Uhm",
    "Uh so"
  ];
  
  phrasings.forEach((p, idx) => {
    const filler = fillers[idx % fillers.length];
    vars.add(`${filler}, ${p.charAt(0).toLowerCase() + p.slice(1)}`);
  });
  
  // 4. Incomplete/partial variations (simulating real-time streaming speech recognition)
  const allCore = [question, ...phrasings];
  allCore.forEach(c => {
    const words = c.split(/\s+/).filter(Boolean);
    if (words.length >= 4) {
      vars.add(words.slice(0, 3).join(" "));
      vars.add(words.slice(0, 4).join(" "));
    }
    
    if (words.length > 0) {
      const lastWord = words[words.length - 1];
      if (lastWord.length > 4) {
        const truncatedLast = lastWord.slice(0, lastWord.length - 3);
        const truncatedSentence = [...words.slice(0, words.length - 1), truncatedLast].join(" ");
        vars.add(truncatedSentence);
        vars.add(truncatedSentence + "...");
      }
    }
  });
  
  // Explicit prefix truncation for core keywords (e.g. "What is Dock...")
  keywords.forEach(kw => {
    if (kw.length > 4) {
      const kwPrefix = kw.slice(0, kw.length - 2);
      vars.add(`What is ${kwPrefix}`);
      vars.add(`What is ${kwPrefix}...`);
      vars.add(`Explain ${kwPrefix}`);
      vars.add(`Explain ${kwPrefix}...`);
    }
  });

  return Array.from(vars).filter(Boolean);
}

// Helper to dynamically extract domain-specific aliases, important terms, and negative terms
function enrichIntent(intent: any) {
  const idPrefix = intent.idPrefix;
  let aliases: string[] = [];
  let importantTerms: string[] = [];
  let negativeTerms: string[] = [];

  const id = idPrefix.toLowerCase();

  if (id.includes('docker') || id.includes('dock')) {
    aliases = ["docker containers", "docker engine", "docker runtime", "docker image", "containerization"];
    importantTerms = ["dockerfile", "image", "layers", "multistage", "container", "volume", "port mapping", "namespaces", "cgroups"];
    negativeTerms = ["kubernetes", "k8s", "pods", "helm", "terraform", "jenkins", "ansible"];
  } else if (id.includes('k8s') || id.includes('kube') || id.includes('kubernetes')) {
    aliases = ["kubernetes cluster", "k8s control plane", "k8s pods", "kubernetes platform"];
    importantTerms = ["pods", "nodes", "etcd", "kubelet", "scheduler", "kube-apiserver", "replica set", "namespaces", "deployment"];
    negativeTerms = ["docker-compose", "terraform", "jenkins", "git", "networking"];
  } else if (id.includes('tf') || id.includes('terraform')) {
    aliases = ["terraform state", "tf configurations", "hashicorp terraform", "iac terraform"];
    importantTerms = ["state lock", "tfstate", "provider", "backend", "hcl", "plan", "apply", "destroy", "drift"];
    negativeTerms = ["docker", "kubernetes", "jenkins", "aws", "vpc", "s3"];
  } else if (id.includes('jen') || id.includes('jenkins')) {
    aliases = ["jenkins pipeline", "jenkins build agent", "jenkins shared library"];
    importantTerms = ["jenkinsfile", "groovy", "pipeline", "controller", "agent", "credentials binding", "triggers", "webhooks"];
    negativeTerms = ["docker-compose", "terraform", "kubernetes"];
  } else if (id.includes('aws')) {
    aliases = ["amazon web services", "aws cloud", "aws infrastructure"];
    importantTerms = ["vpc", "iam", "s3", "ec2", "autoscaling", "load balancer", "lambda", "kms", "subnets"];
    negativeTerms = ["gcp", "azure", "docker", "kubernetes"];
  } else if (id.includes('git')) {
    aliases = ["git history", "git repository", "vcs git"];
    importantTerms = ["merge", "rebase", "conflict", "reflog", "stash", "checkout", "pull", "fetch", "commit"];
    negativeTerms = ["docker", "kubernetes", "jenkins", "terraform"];
  } else if (id.includes('net') || id.includes('networking')) {
    aliases = ["network protocols", "osi layer", "dns resolution"];
    importantTerms = ["tcp", "udp", "http", "https", "ssl", "tls", "cidr", "subnet", "nat", "router", "gateway"];
    negativeTerms = ["docker", "kubernetes", "jenkins", "terraform"];
  } else if (id.includes('cicd')) {
    aliases = ["continuous integration continuous deployment", "ci cd pipeline"];
    importantTerms = ["canary", "blue-green", "rollbacks", "security scanning", "artifacts", "database migration"];
    negativeTerms = ["kubernetes", "terraform", "docker"];
  } else if (id.includes('mon') || id.includes('monitoring')) {
    aliases = ["prometheus monitoring", "grafana dashboards", "observability stack"];
    importantTerms = ["golden signals", "metrics", "logs", "traces", "alert fatigue", "prometheus", "grafana", "opentelemetry"];
    negativeTerms = ["docker", "kubernetes", "terraform"];
  } else if (id.includes('sre')) {
    aliases = ["site reliability engineering", "sre practices"];
    importantTerms = ["slo", "sli", "sla", "error budget", "toil", "post-mortem", "chaos engineering", "on-call"];
    negativeTerms = ["docker", "terraform"];
  } else if (id.includes('tro') || id.includes('troubleshooting')) {
    aliases = ["production debugging", "systems troubleshooting"];
    importantTerms = ["diagnose cpu", "504 timeout", "out of memory", "oom killer", "slow query", "crashloop", "telnet"];
    negativeTerms = ["docker", "terraform"];
  } else if (id.includes('sec') || id.includes('security')) {
    aliases = ["cybersecurity", "application security", "data encryption"];
    importantTerms = ["least privilege", "symmetric", "asymmetric", "sql injection", "oauth", "ddos", "vulnerability"];
    negativeTerms = ["kubernetes", "terraform"];
  } else if (id.includes('sys') || id.includes('system_design')) {
    aliases = ["distributed systems design", "architecture blueprint"];
    importantTerms = ["horizontal scaling", "vertical scaling", "cap theorem", "message queue", "load balancer", "sharding", "replication"];
    negativeTerms = ["linux", "bash", "commands"];
  } else if (id.includes('linux') || id.includes('lin')) {
    aliases = ["linux kernel", "bash operating system"];
    importantTerms = ["inodes", "links", "boot process", "permissions", "process states", "swap space"];
    negativeTerms = ["docker", "kubernetes", "terraform"];
  } else if (id.includes('hr') || id.includes('behavioral') || id.includes('comm') || id.includes('lead')) {
    aliases = ["soft skills", "hr behavioral questions", "leadership qualities"];
    importantTerms = ["strengths", "weaknesses", "conflict resolution", "mentorship", "mentoring", "remoteteam", "salary expectations"];
    negativeTerms = ["docker", "kubernetes", "terraform", "jenkins"];
  } else {
    aliases = intent.keywords.map((kw: string) => `${kw} concept`);
    importantTerms = [...intent.keywords];
    negativeTerms = ["unrelated-technology"];
  }

  return {
    aliases,
    importantTerms,
    negativeTerms
  };
}

// Target directory
const targetDir = path.join(process.cwd(), 'src', 'data', 'datasets');

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

let totalCanonicalIntents = 0;
let totalExpandedVariations = 0;

for (const [category, intents] of Object.entries(categoriesData)) {
  const datasetItems: any[] = [];
  
  intents.forEach((intent, idx) => {
    // Dynamically enrich intent with domain-specific metadata
    const { aliases, importantTerms, negativeTerms } = enrichIntent(intent);
    
    // Programmatically expand intent into many high-fidelity spoken variations
    const variations = generateVariations(intent.question, intent.phrasings, intent.keywords);
    
    const canonicalId = `${intent.idPrefix}-canonical`;
    
    datasetItems.push({
      id: canonicalId,
      category,
      question: intent.question,
      keywords: intent.keywords,
      aliases,
      importantTerms,
      negativeTerms,
      variations,
      answerTemplate: intent.answerTemplate,
      difficulty: intent.difficulty
    });
    
    totalExpandedVariations += variations.length;
  });
  
  totalCanonicalIntents += datasetItems.length;
  
  const filePath = path.join(targetDir, `${category}.json`);
  fs.writeFileSync(filePath, JSON.stringify(datasetItems, null, 2), 'utf8');
  console.log(`Generated ${datasetItems.length} canonical intents (${datasetItems.reduce((acc, x) => acc + x.variations.length, 0)} variations) for category: ${category} -> Saved to ${filePath}`);
}

console.log(`\nSUCCESS: Programmatically generated ${totalCanonicalIntents} canonical intents with ${totalExpandedVariations} total expanded variations across ${Object.keys(categoriesData).length} categories!`);

