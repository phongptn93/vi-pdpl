namespace Demo.Api.Entities;

public class Employee : BaseEntity
{
    /// <summary>Họ tên nhân viên</summary>
    public string FullName { get; set; }
    public string PhoneNumber { get; set; }
    public string Email { get; set; }
    public DateTime? BirthDate { get; set; }
    public string CreatedBy { get; set; }
}
