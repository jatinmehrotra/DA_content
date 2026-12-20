# Placement Prep Agents: Multi-Agent A2A Demo with Strands

Demo from my keynote **"Faster, Smarter, More Efficient Systems (with AI)"** at AWS Community Day Bhopal 2026.

Three AI agents, built with [Strands Agents](https://strandsagents.com), working as a team over **A2A** (Agent-to-Agent protocol):

```
            You: "Prep me for Amazon"
                       |
               ORCHESTRATOR AGENT          (orchestrator.py)
              splits the job, merges answers
                 /              \
            A2A /                \ A2A
               /                  \
      RESUME AGENT          INTERVIEW COACH AGENT
   strengths + gaps        questions + model answers
   (resume_agent.py)         (coach_agent.py)
     port 9001                 port 9002
```

Each agent has one job. The orchestrator never does the work itself; it only delegates.

## Files

| File | What it does |
|---|---|
| `resume_agent.py` | Specialist 1. Reads a resume, returns 3 strengths and 3 gaps. A2A server on port 9001 |
| `coach_agent.py` | Specialist 2. Writes 3 likely interview questions with model answers. A2A server on port 9002 |
| `orchestrator.py` | The team lead. Reads the resume PDF, calls both specialists over A2A and merges their answers |
| `sample_resume.pdf` | A fictional 4th year CSE student's resume, used by default |
| `requirements.txt` | Python packages (Strands with A2A, boto3, pypdf to read the PDF) |

## Before you start

1. **Python 3.10 to 3.13** (3.12 recommended). Check with `python3 --version`.
   On a Mac, the built-in `python3` is often **3.9, which is too old**. Install 3.12 with `brew install python@3.12` and use `python3.12` in the setup below.
2. **An AWS account** with access to an Amazon Bedrock model (the agents use a Bedrock model by default).
3. **AWS CLI** installed and logged in:
   ```bash
   aws login
   ```
   Use a Region where Bedrock is available, for example `us-west-2` or `us-east-1`.

## Setup with a virtual environment

A virtual environment keeps this project's packages separate from the rest of your laptop.

**macOS / Linux**
```bash
cd "aws cd bhopal 26"            # the folder you cloned
python3.12 -m venv .venv          # 1. create the virtual environment (Python 3.10+)
source .venv/bin/activate         # 2. switch it on (you will see (.venv) in your prompt)
pip install --upgrade pip
pip install -r requirements.txt   # 3. install Strands with A2A support
```

**Windows (PowerShell)**
```powershell
cd "aws cd bhopal 26"
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt
```

Every time you open a new terminal, activate the virtual environment again before running anything.

## Run the demo

You need **3 terminals**, all with the virtual environment activated.

**Terminal 1: start the Resume Agent**
```bash
python resume_agent.py
```

**Terminal 2: start the Interview Coach Agent**
```bash
python coach_agent.py
```

**Terminal 3: run the Orchestrator**
```bash
python orchestrator.py                  # uses sample_resume.pdf
python orchestrator.py my_resume.pdf    # or use your own resume PDF
```

Type a company name (or press Enter for Amazon). You will see the **Resume Agent's** answer, then the **Interview Coach Agent's** answer, each in its own box, and finally the orchestrator's **merged prep plan**.

To stop the agents, press `Ctrl + C` in terminals 1 and 2.

## Make it yours

- Use **your own resume**: put your PDF in this folder and run `python orchestrator.py my_resume.pdf`. (Text-based PDFs work best. A scanned image of a resume has no text to read.)
- Change a **system prompt** to give an agent a new job. For example, turn the Interview Coach into a Viva Coach for your practicals.
- Add a third specialist (for example, a "Salary Negotiation Agent" on port 9003) and give the orchestrator a new tool for it.

## Common problems

| Problem | Fix |
|---|---|
| `No matching distribution found for strands-agents` | Your venv uses Python 3.9 or older. Delete `.venv` and recreate it with `python3.12 -m venv .venv` |
| `ModuleNotFoundError: No module named 'strands'` | Activate the virtual environment, then run `pip install -r requirements.txt` |
| `Connection refused` from the orchestrator | Start `resume_agent.py` and `coach_agent.py` first and keep them running |
| Credentials or `ExpiredToken` error | Run `aws login` again |
| `AccessDeniedException` from Bedrock | Use a Region where Bedrock is available and check that your account can use the model |
| `No such file or directory: 'sample_resume.pdf'` | Run the command from inside the project folder, or pass the full path to your PDF |
| Port already in use | Another program is on 9001 or 9002. Close it, or change the `port` in the agent file and the `endpoint` in `orchestrator.py` |

## Next steps: deploy to production with Amazon Bedrock AgentCore

Right now the agents run on your laptop. To make them available to real users, deploy them to **Amazon Bedrock AgentCore**. AgentCore runs your agent for you and handles the runtime, isolated sessions per user, memory, identity and observability, so you do not build any of that infrastructure yourself.

1. **Create an AWS Free Tier account** if you do not have one yet: [aws.amazon.com/free](https://aws.amazon.com/free/?trk=b4797843-527c-454b-9d4d-3e78364f7c3f&sc_channel=el). New accounts get free credits to try services. Set a budget alert in AWS Budgets, and delete what you deploy when you are done experimenting.
2. **Install the AgentCore CLI and deploy a Strands agent** by following the official guide: [Get started with AgentCore Runtime using the AgentCore CLI](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-get-started-cli.html?trk=b4797843-527c-454b-9d4d-3e78364f7c3f&sc_channel=el).
3. **Learn the full picture** (prerequisites, project structure, memory, observability and cleanup): [Get started with Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/agentcore-get-started-cli.html?trk=b4797843-527c-454b-9d4d-3e78364f7c3f&sc_channel=el).
4. **Learn more about A2A in Strands**: [Agent-to-Agent (A2A) Protocol](https://strandsagents.com/latest/documentation/docs/user-guide/concepts/multi-agent/agent-to-agent/).

Once deployed, put the live link on your resume. "Built and deployed a multi-agent AI system" beats "Familiar with AI" every time.

## Questions?

DM me on Instagram: **[@jmeh_20](https://www.instagram.com/jmeh_20/)**. Ask me about AWS, agents or careers.

If this helped, star the repo and tag me when you ship something.
