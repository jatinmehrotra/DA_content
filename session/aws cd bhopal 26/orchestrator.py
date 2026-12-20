"""
ORCHESTRATOR AGENT (the team lead)
Job: split your request, ask the two specialists over A2A, merge their answers.
It never does the specialist work itself.

Start resume_agent.py and coach_agent.py first, then:
Run:  python orchestrator.py                  (uses sample_resume.pdf)
      python orchestrator.py my_resume.pdf    (uses your own resume)
"""
import sys
from pypdf import PdfReader
from strands import Agent, tool
from strands.agent.a2a_agent import A2AAgent

# 1. Point to the two specialist agents (they are A2A servers on your laptop)
resume_agent = A2AAgent(endpoint="http://127.0.0.1:9001")
coach_agent = A2AAgent(endpoint="http://127.0.0.1:9002")


# Print a specialist's answer in a clear box, so the audience can see
# exactly what each agent said before the orchestrator merges them.
def show(title: str, text: str) -> None:
    print("\n" + "=" * 60)
    print(f"  {title}")
    print("=" * 60)
    print(text)
    print("=" * 60 + "\n")


# 2. Wrap each remote agent as a tool, so the orchestrator can call it.
#    The docstring tells the model WHEN to use the tool.
@tool
def review_resume(resume: str, company: str) -> str:
    """Ask the Resume Agent for 3 strengths and 3 gaps of this resume for the company."""
    result = resume_agent(f"Company: {company}\nResume:\n{resume}")
    answer = str(result.message["content"][0]["text"])
    show("RESUME AGENT says", answer)  # print it BEFORE the orchestrator merges it
    return answer


@tool
def get_interview_questions(company: str, strengths_and_gaps: str) -> str:
    """Ask the Interview Coach Agent for 3 likely questions with model answers."""
    result = coach_agent(f"Company: {company}\nCandidate profile:\n{strengths_and_gaps}")
    answer = str(result.message["content"][0]["text"])
    show("INTERVIEW COACH AGENT says", answer)  # print it BEFORE the merge
    return answer


# 3. The orchestrator: a normal Strands agent whose tools are the other agents
orchestrator = Agent(
    system_prompt=(
        "You are a placement prep orchestrator. You never review resumes or write "
        "questions yourself. First call review_resume. Then pass its answer to "
        "get_interview_questions. Finally merge both into one short prep plan."
    ),
    tools=[review_resume, get_interview_questions],
)

# Read the resume text out of a PDF file.
# By default it uses sample_resume.pdf (a fictional 4th year CSE student).
# Use your own:  python orchestrator.py my_resume.pdf
def read_resume(pdf_path: str) -> str:
    reader = PdfReader(pdf_path)
    return "\n".join(page.extract_text() for page in reader.pages)


if __name__ == "__main__":
    # 4. Load the resume PDF (your own file if you pass one, else the sample)
    pdf_path = sys.argv[1] if len(sys.argv) > 1 else "sample_resume.pdf"
    resume = read_resume(pdf_path)
    print(f"Loaded resume from {pdf_path}")

    company = input("Which company are you preparing for? ").strip() or "Amazon"
    # 5. One request in. You will see each specialist's answer first,
    #    then the orchestrator's merged prep plan at the end.
    print("\n>>> ORCHESTRATOR is delegating to the specialists...\n")
    orchestrator(f"Prep me for {company}. Here is my resume:\n{resume}")
