"""
INTERVIEW COACH AGENT (specialist #2)
Job: write likely interview questions with short model answers. Nothing else.

It runs as a small A2A server on port 9002, so other agents can talk to it.
Run:  python coach_agent.py   (keep this terminal open)
"""
from strands import Agent
from strands.multiagent.a2a import A2AServer


# A factory = a function that builds a fresh agent for every conversation.
def create_agent(context_id: str) -> Agent:
    return Agent(
        name="Interview Coach Agent",
        description="Writes likely interview questions and model answers.",
        # The system prompt is the agent's job description.
        system_prompt=(
            "You are an interview coach for college students. "
            "Given a target company and a candidate's strengths and gaps, "
            "write 3 likely interview questions. For each, add a 2 line model answer."
        ),
        callback_handler=None,
    )


if __name__ == "__main__":
    print("Interview Coach Agent running on http://127.0.0.1:9002")
    # Expose the agent over A2A on port 9002
    A2AServer(agent_factory=create_agent, port=9002).serve()
