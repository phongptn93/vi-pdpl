namespace Demo.Api.Ai;

public class SupportBot
{
    private readonly ILlmClient _chat;
    public string Prompt(Employee e, string question) => $"Nhân viên {e.FullName} ({e.PhoneNumber}) hỏi: {question}";
}
