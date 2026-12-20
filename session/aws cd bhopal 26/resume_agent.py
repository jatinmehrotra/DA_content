"""
RESUME AGENT (specialist #1)
Job: read a resume and list strengths and gaps. Nothing else.

It runs as a small A2A server on port 9001, so other agents can talk to it.
Run:  python resume_agent.py   (keep this terminal open)
"""
from strands import Agent
from strands.multiagent.a2a import A2AServer


# A factory = a function that builds a fresh agent for every conversation.
# This keeps two users' chats separate from each other.
def create_agent(context_id: str) -> Agent:
    return Agent(
        name="Resume Agent",
        description="Reviews a resume and lists strengths and gaps.",
        # The system prompt is the agent's job description.
        system_prompt=(
            "You are a resume reviewer for college students. "
            "Given a resume and a target company, reply with exactly: "
            "3 strengths and 3 gaps, as short bullet points. Be honest and kind."
        ),
        callback_handler=None,  # do not print the agent's thinking in this terminal
    )


if __name__ == "__main__":
    print("Resume Agent running on http://127.0.0.1:9001")
    # Expose the agent over A2A (Agent-to-Agent protocol) on port 9001
    A2AServer(agent_factory=create_agent, port=9001).serve()
