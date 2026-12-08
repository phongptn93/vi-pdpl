namespace Demo.Api.Entities;

public class Device : BaseEntity
{
    public string SerialNumber { get; set; }
    public Guid EmployeeId { get; set; }
    public decimal? Latitude { get; set; }
    public decimal? Longitude { get; set; }
}
